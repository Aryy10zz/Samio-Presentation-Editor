/**
 * src/editor/controllers/transformController.ts
 *
 * TransformController — listens to Fabric canvas transformation events and
 * writes the resulting geometry back to the Document Model via the Zustand
 * store.
 *
 * Design principles:
 * ─────────────────
 * • Transformations (move, resize, rotate) happen in Fabric's interactive
 *   layer.  When the user finishes an interaction, Fabric fires
 *   `object:modified`.  The controller reads the final Fabric state and
 *   pushes it to `updateElement` in the store — Fabric objects are
 *   NEVER the source of truth.
 *
 * • A snapshot is taken just before a transformation begins (`object:moving`
 *   first call) so that undo correctly restores the pre-drag state.
 *
 * • The controller is stateless between interactions and can be safely
 *   re-attached when the canvas is re-created.
 *
 * Usage:
 *   const tc = new TransformController()
 *   tc.attachCanvas(fabricCanvasInstance)
 *   // on unmount:
 *   tc.detachCanvas()
 */

import { usePresenterStore } from '@/store/slideStore'
import type { SlideElement } from '@/document/elementModel'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FabricCanvas = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FabricObject = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FabricEvent = any

export class TransformController {
    private canvas: FabricCanvas | null = null

    /**
     * Whether we have already taken an undo snapshot for the current
     * drag gesture.  Prevents multiple snapshots for a single drag.
     */
    private snapshotTaken = false

    // ── Private bound handlers (so we can removeEventListener cleanly) ────────

    private _onMoving = (e: FabricEvent) => this._handleMoving(e)
    private _onScaling = (e: FabricEvent) => this._handleScaling(e)
    private _onRotating = (e: FabricEvent) => this._handleRotating(e)
    private _onModified = (e: FabricEvent) => this._handleModified(e)
    private _onMouseUp = () => { this.snapshotTaken = false }

    // ── Lifecycle ─────────────────────────────────────────────────────────────

    /**
     * Attach to a Fabric canvas instance and begin listening for events.
     * Safe to call multiple times (detaches previous canvas first).
     */
    attachCanvas(canvas: FabricCanvas): void {
        if (this.canvas) this.detachCanvas()
        this.canvas = canvas

        canvas.on('object:moving', this._onMoving)
        canvas.on('object:scaling', this._onScaling)
        canvas.on('object:rotating', this._onRotating)
        canvas.on('object:modified', this._onModified)
        canvas.on('mouse:up', this._onMouseUp)
    }

    /**
     * Detach from the canvas and stop listening for events.
     * Call on component unmount.
     */
    detachCanvas(): void {
        if (!this.canvas) return
        this.canvas.off('object:moving', this._onMoving)
        this.canvas.off('object:scaling', this._onScaling)
        this.canvas.off('object:rotating', this._onRotating)
        this.canvas.off('object:modified', this._onModified)
        this.canvas.off('mouse:up', this._onMouseUp)
        this.canvas = null
        this.snapshotTaken = false
    }

    // ── Event handlers ────────────────────────────────────────────────────────

    /**
     * Fires repeatedly while the user drags an object.
     * We take a single undo snapshot at the START of the drag.
     */
    private _handleMoving(_e: FabricEvent): void {
        if (!this.snapshotTaken) {
            usePresenterStore.getState().snapshot()
            this.snapshotTaken = true
        }
    }

    /**
     * Fires repeatedly while the user scales an object.
     * Same snapshot logic as moving.
     */
    private _handleScaling(_e: FabricEvent): void {
        if (!this.snapshotTaken) {
            usePresenterStore.getState().snapshot()
            this.snapshotTaken = true
        }
    }

    /**
     * Fires repeatedly while the user rotates an object.
     */
    private _handleRotating(_e: FabricEvent): void {
        if (!this.snapshotTaken) {
            usePresenterStore.getState().snapshot()
            this.snapshotTaken = true
        }
    }

    /**
     * Fires once when a transformation gesture ends (mouse up after drag).
     * This is where we commit the final Fabric state to the Document Model.
     */
    private _handleModified(e: FabricEvent): void {
        const target: FabricObject = e.target
        if (!target) return

        const { activeSlideId, updateElement } = usePresenterStore.getState()
        if (!activeSlideId) return

        // Handle both single-object and ActiveSelection (multi-select) cases
        const objects: FabricObject[] = target.type === 'activeSelection'
            ? target.getObjects()
            : [target]

        for (const obj of objects) {
            if (!obj.id) continue
            const patch = this._fabricObjectToPatch(obj)
            updateElement(activeSlideId, obj.id as string, patch)
        }

        // Reset snapshot guard — next gesture will take a fresh snapshot
        this.snapshotTaken = false
    }

    // ── Translation helpers ───────────────────────────────────────────────────

    /**
     * Extract Document Model geometry fields from a Fabric object.
     *
     * Fabric stores geometry as `left/top` (origin = top-left of object before
     * rotation) and separate `scaleX/scaleY` multipliers.  We normalise these
     * into absolute `x/y/width/height/rotation` coordinates matching the
     * Document Model schema.
     */
    private _fabricObjectToPatch(obj: FabricObject): Partial<SlideElement> {
        // getScaledWidth/Height returns the dimensions after scaling transforms
        const width = Math.round(obj.getScaledWidth?.() ?? obj.width ?? 0)
        const height = Math.round(obj.getScaledHeight?.() ?? obj.height ?? 0)

        const patch: Partial<SlideElement> = {
            x: Math.round(obj.left ?? 0),
            y: Math.round(obj.top ?? 0),
            width: Math.max(1, width),
            height: Math.max(1, height),
            rotation: Math.round(obj.angle ?? 0),
            opacity: obj.opacity ?? 1,
        }

        // Text-specific fields
        if (obj.type === 'textbox' || obj.type === 'i-text' || obj.type === 'text') {
            Object.assign(patch, {
                content: obj.text ?? '',
                fontSize: obj.fontSize ?? 18,
                fontFamily: obj.fontFamily ?? 'Inter',
                color: typeof obj.fill === 'string' ? obj.fill : '#F9FAFB',
                fontWeight: String(obj.fontWeight ?? 'normal'),
                fontStyle: obj.fontStyle ?? 'normal',
                underline: obj.underline ?? false,
                textAlign: obj.textAlign ?? 'left',
            })
        }

        // Shape-specific fields
        if (obj.type === 'rect' || obj.type === 'circle' || obj.type === 'triangle') {
            Object.assign(patch, {
                fill: typeof obj.fill === 'string' ? obj.fill : '#DC2626',
                stroke: obj.stroke ?? 'transparent',
                strokeWidth: obj.strokeWidth ?? 0,
            })
        }

        return patch
    }
}

/** Singleton instance shared across the editor session. */
export const transformController = new TransformController()
