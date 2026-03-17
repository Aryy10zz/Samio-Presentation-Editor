/**
 * src/editor/rendering/renderingPipeline.ts
 *
 * RenderingPipeline — orchestrates rendering the Document Model onto a Fabric
 * canvas with surgical, per-element updates where possible.
 *
 * Key behaviours:
 * ──────────────
 * • `renderSlide(slide)` — full re-render: clears canvas, rebuilds all objects.
 *   Used on slide switch, undo/redo that changes many elements, and template load.
 *
 * • `syncElements(elements)` — deterministic partial sync:
 *   1. Remove Fabric objects whose IDs are no longer in the model.
 *   2. Add new Fabric objects for elements that don't yet exist on canvas.
 *   3. Apply in-place property updates for elements whose data changed.
 *   4. Re-order canvas _objects to match model array (z-order source of truth).
 *   Called by the `useEffect` in FabricCanvas that watches `activeSlide.elements`.
 *
 * • `exportDataUrl(multiplier)` — PNG export at any resolution.
 */

import { elementToFabricObject } from './elementFactory'
import { usePresenterStore } from '@/store/slideStore'
import type { Slide } from '@/document/slideModel'
import type { SlideElement, TextElement, ShapeElement } from '@/document/elementModel'
import { v4 as uuidv4 } from 'uuid'
import { fabricObjectToPatch } from './elementFactory'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FabricCanvas = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FabricLib    = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FabricObject = any

export class RenderingPipeline {
    private canvas: FabricCanvas | null = null
    private fabric: FabricLib   | null = null

    // ── Lifecycle ─────────────────────────────────────────────────────────────

    attachCanvas(canvas: FabricCanvas, fabric: FabricLib): void {
        this.canvas = canvas
        this.fabric = fabric
    }

    dispose(): void {
        this.canvas = null
        this.fabric = null
    }

    // ── Full slide render ─────────────────────────────────────────────────────

    /**
     * Fully re-render a slide — clears canvas and rebuilds all Fabric objects
     * from the Document Model.  This is the slow path; prefer syncElements for
     * incremental updates.
     */
    async renderSlide(slide: Slide): Promise<void> {
        const canvas = this.canvas
        const fabric = this.fabric
        if (!canvas || !fabric) return

        canvas.discardActiveObject()
        canvas.clear()
        canvas.backgroundColor = slide.background ?? '#1E1E2E'

        // Legacy template path: slide carries raw Fabric JSON (_legacyTemplateJson)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if ((slide as any)._legacyTemplateJson?.length > 0) {
            await this._renderLegacyTemplate(slide)
        } else if (slide.elements?.length > 0) {
            for (const el of slide.elements) {
                const obj = await elementToFabricObject(el, fabric)
                if (obj) canvas.add(obj)
            }
        }

        canvas.renderAll()
    }

    // ── Incremental sync ──────────────────────────────────────────────────────

    /**
     * Deterministic partial sync: bring the canvas in line with `elements`
     * without a full clear/rebuild unless necessary.
     *
     * Algorithm:
     *   1. Build a map[id → fabricObj] of what's on canvas right now.
     *   2. Remove objects whose IDs are gone from the model.
     *   3. For each element in the model:
     *      a. If a matching Fabric object exists → apply in-place property update.
     *      b. Otherwise → create and add a new Fabric object.
     *   4. Re-order canvas._objects to match the model array order.
     *   5. Request a single renderAll().
     */
    async syncElements(
        elements: SlideElement[],
        background?: string,
        persistingGuard?: { current: boolean }
    ): Promise<void> {
        const canvas = this.canvas
        const fabric = this.fabric
        if (!canvas || !fabric) return
        if (persistingGuard?.current) return

        // Step 1: map existing canvas objects
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const canvasObjects: FabricObject[] = canvas.getObjects()
        const objMap = new Map<string, FabricObject>()
        canvasObjects.forEach((o: FabricObject) => { if (o.id) objMap.set(o.id, o) })

        const modelIds = new Set(elements.map(e => e.id))

        // Step 2: remove stale objects
        canvasObjects.forEach((o: FabricObject) => {
            if (o.id && !modelIds.has(o.id)) {
                canvas.remove(o)
                objMap.delete(o.id)
            }
        })

        // Step 3: add new / update existing
        for (const el of elements) {
            const existing = objMap.get(el.id)
            if (existing) {
                this._updateFabricObject(existing, el)
            } else {
                const obj = await elementToFabricObject(el, fabric)
                if (obj) {
                    canvas.add(obj)
                    objMap.set(el.id, obj)
                }
            }
        }

        // Step 4: reorder canvas._objects to match model z-order
        // Non-tagged objects (guides) float to the top.
        const newOrder: FabricObject[] = []
        elements.forEach(el => {
            const obj = objMap.get(el.id)
            if (obj) newOrder.push(obj)
        })
        canvas.getObjects().forEach((o: FabricObject) => {
            if (!o.id) newOrder.push(o) // guide lines, overlays
        })
        canvas._objects = newOrder

        // Step 5: apply background
        if (background != null) canvas.backgroundColor = background

        canvas.renderAll()
    }

    // ── Update a single Fabric object in-place ────────────────────────────────

    /**
     * Apply Document Model element data to an existing Fabric object in-place.
     * Avoids creating a new object and avoids triggering a full re-render.
     */
    updateElement(fabricObj: FabricObject, el: SlideElement): void {
        this._updateFabricObject(fabricObj, el)
        this.canvas?.renderAll()
    }

    // ── Export ────────────────────────────────────────────────────────────────

    exportDataUrl(multiplier = 1): string {
        if (!this.canvas) return ''
        return this.canvas.toDataURL({ format: 'png', multiplier }) as string
    }

    requestRender(): void {
        this.canvas?.renderAll()
    }

    // ── Private helpers ───────────────────────────────────────────────────────

    private _updateFabricObject(obj: FabricObject, el: SlideElement): void {
        // Common geometry
        obj.set({
            left: el.x,
            top: el.y,
            angle: el.rotation ?? 0,
            opacity: el.opacity ?? 1,
        })

        // Scale the object if width/height changed externally (e.g. undo write-back)
        if (el.type !== 'text') {
            const currentW = obj.getScaledWidth?.() ?? obj.width
            const currentH = obj.getScaledHeight?.() ?? obj.height
            if (Math.abs(currentW - el.width) > 0.5 || Math.abs(currentH - el.height) > 0.5) {
                obj.set({
                    scaleX: el.width  / (obj.width  || 1),
                    scaleY: el.height / (obj.height || 1),
                })
            }
        }

        // Text-specific
        if (el.type === 'text') {
            const t = el as TextElement
            obj.set({
                text: t.content,
                fontSize: t.fontSize,
                fontFamily: t.fontFamily,
                fill: t.color,
                fontWeight: t.fontWeight ?? 'normal',
                fontStyle: t.fontStyle ?? 'normal',
                underline: t.underline ?? false,
                textAlign: t.textAlign ?? 'left',
                width: el.width,
            })
        }

        // Shape-specific
        if (el.type === 'shape') {
            const s = el as ShapeElement
            obj.set({
                fill: s.fill,
                stroke: s.stroke ?? 'transparent',
                strokeWidth: s.strokeWidth ?? 0,
            })
        }

        obj.setCoords?.()
    }

    private async _renderLegacyTemplate(slide: Slide): Promise<void> {
        const canvas = this.canvas
        const fabric = this.fabric
        if (!canvas || !fabric) return

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const legacyJson = (slide as any)._legacyTemplateJson
        await new Promise<void>(resolve => {
            fabric.util.enlivenObjects(
                legacyJson,
                (objs: FabricObject[]) => {
                    objs.forEach(o => {
                        o.set({ selectable: true, evented: true })
                        if (!o.id) o.id = uuidv4()
                        canvas.add(o)
                    })
                    canvas.renderAll()
                    resolve()
                },
                'fabric'
            )
        })

        // Convert legacy objects to Document Model elements
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const newElements: SlideElement[] = canvas.getObjects().map((obj: any) => {
            const patch = fabricObjectToPatch(obj)
            return {
                id: obj.id ?? uuidv4(),
                type: obj.type === 'textbox' || obj.type === 'i-text' ? 'text'
                    : obj.type === 'image' ? 'image' : 'shape',
                x: patch.x ?? 0,
                y: patch.y ?? 0,
                width: patch.width ?? 100,
                height: patch.height ?? 60,
                ...patch,
            } as SlideElement
        })
        usePresenterStore.getState().updateSlideElements(slide.id, newElements)
    }
}

/** Singleton instance shared across the editor session. */
export const renderingPipeline = new RenderingPipeline()
