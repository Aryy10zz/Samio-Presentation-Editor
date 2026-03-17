/**
 * src/editor/controllers/layerController.ts
 *
 * LayerController — manages z-order (stacking) of elements within a slide.
 *
 * Design principles:
 * ─────────────────
 * • The `slide.elements` ORDER is the canonical z-index — index 0 is drawn
 *   first (bottom), the last index is drawn on top.
 * • Fabric's visual stacking is a DERIVED VIEW; after every Document Model
 *   update the controller re-orders the canvas objects to match.
 * • All four operations go through the Zustand store's `updateSlideElements`.
 *   No direct Fabric mutation is the primary path.
 *
 * Wiring:
 *   const lc = new LayerController()
 *   lc.attachCanvas(fabricCanvasInstance)
 *   lc.bringForward(slideId, elementId)
 */

import { usePresenterStore } from '@/store/slideStore'
import type { SlideElement } from '@/document/elementModel'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FabricCanvas = any

export class LayerController {
    private canvas: FabricCanvas | null = null

    attachCanvas(canvas: FabricCanvas): void {
        this.canvas = canvas
    }

    detachCanvas(): void {
        this.canvas = null
    }

    // ── Public API ────────────────────────────────────────────────────────────

    /** Move element one position forward (toward front). */
    bringForward(slideId: string, elementId: string): void {
        this._reorder(slideId, elementId, 'forward')
    }

    /** Move element one position backward (toward back). */
    sendBackward(slideId: string, elementId: string): void {
        this._reorder(slideId, elementId, 'backward')
    }

    /** Move element to front (last index). */
    bringToFront(slideId: string, elementId: string): void {
        this._reorder(slideId, elementId, 'front')
    }

    /** Move element to back (first index). */
    sendToBack(slideId: string, elementId: string): void {
        this._reorder(slideId, elementId, 'back')
    }

    // ── Implementation ────────────────────────────────────────────────────────

    private _reorder(
        slideId: string,
        elementId: string,
        direction: 'forward' | 'backward' | 'front' | 'back'
    ): void {
        const { presentation, updateSlideElements, snapshot } = usePresenterStore.getState()
        const slide = presentation.slides.find(s => s.id === slideId)
        if (!slide) return

        const elements = [...slide.elements]
        const idx = elements.findIndex(el => el.id === elementId)
        if (idx === -1) return

        let newIdx: number
        switch (direction) {
            case 'forward':  newIdx = Math.min(elements.length - 1, idx + 1); break
            case 'backward': newIdx = Math.max(0, idx - 1); break
            case 'front':    newIdx = elements.length - 1; break
            case 'back':     newIdx = 0; break
            default:         return
        }

        if (newIdx === idx) return

        snapshot()

        // Reorder Document Model array
        const [removed] = elements.splice(idx, 1)
        elements.splice(newIdx, 0, removed)
        updateSlideElements(slideId, elements)

        // Sync Fabric canvas stacking to match Document Model
        this._syncFabricOrder(elements)
    }

    /**
     * Re-order Fabric objects to match the Document Model elements array.
     * Called after every reorder operation so Fabric always reflects the model.
     * This avoids any "bring to front / send to back" calls on Fabric directly.
     */
    private _syncFabricOrder(elements: SlideElement[]): void {
        const canvas = this.canvas
        if (!canvas) return

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const objects: any[] = canvas.getObjects()

        // Build a map: elementId → fabricObject
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const objMap = new Map<string, any>()
        objects.forEach(o => { if (o.id) objMap.set(o.id, o) })

        // Remove all objects then re-add in Document Model order
        // Using canvas._objects directly is the most reliable way to reorder
        // without triggering individual Fabric events for each move.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const newOrder: any[] = []
        elements.forEach(el => {
            const obj = objMap.get(el.id)
            if (obj) newOrder.push(obj)
        })

        // Preserve any untagged objects (e.g. guide lines) at the top
        objects.forEach(o => {
            if (!o.id) newOrder.push(o)
        })

        // Replace internal array reference and request a single render
        canvas._objects = newOrder
        canvas.renderAll()
    }
}

/** Singleton instance shared across the editor session. */
export const layerController = new LayerController()
