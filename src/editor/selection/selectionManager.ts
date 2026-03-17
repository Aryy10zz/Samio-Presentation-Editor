/**
 * src/editor/selection/selectionManager.ts
 *
 * SelectionManager — controls which canvas elements are currently selected.
 *
 * Design principles:
 * ─────────────────
 * • Selection state is owned by the Zustand store (not Fabric objects).
 *   `activeElementId` tracks the single primary selection.
 *   `selectedElementIds` (Set) tracks a multi-selection.
 *
 * • The manager talks to the Fabric canvas via the injected `FabricCanvas`
 *   reference so it can apply visual highlighting without storing data inside
 *   Fabric objects.
 *
 * • Callers (FabricCanvas.tsx event listeners) create ONE shared instance and
 *   call the public API methods.  React components read selection state
 *   exclusively from the Zustand store.
 *
 * Usage:
 *   const sm = new SelectionManager()
 *   sm.attachCanvas(fabricCanvasInstance)
 *
 *   // Inside a Fabric selection:created event:
 *   sm.onFabricSelectionCreated(event)
 *
 *   // From keyboard shortcut handler (Ctrl+A):
 *   sm.selectAll(slideId)
 */

import { usePresenterStore } from '@/store/slideStore'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FabricCanvas = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FabricObject = any

export class SelectionManager {
    /** The currently attached Fabric canvas instance. */
    private canvas: FabricCanvas | null = null

    /**
     * Set of all currently selected element IDs.
     * The Zustand store's `activeElementId` always reflects the *primary*
     * (last clicked) selection.
     */
    private selectedIds: Set<string> = new Set()

    // ── Canvas attachment ─────────────────────────────────────────────────────

    /**
     * Bind this manager to a Fabric canvas instance.
     * Call this once after the canvas is initialised.
     */
    attachCanvas(canvas: FabricCanvas): void {
        this.canvas = canvas
    }

    /**
     * Detach from the current canvas (call on component unmount).
     */
    detachCanvas(): void {
        this.canvas = null
    }

    // ── Query ─────────────────────────────────────────────────────────────────

    /** Returns the set of currently selected element IDs (immutable view). */
    getSelectedIds(): ReadonlySet<string> {
        return this.selectedIds
    }

    /** Returns true if any elements are selected. */
    hasSelection(): boolean {
        return this.selectedIds.size > 0
    }

    /** Returns true if exactly one element is selected. */
    isSingleSelection(): boolean {
        return this.selectedIds.size === 1
    }

    /** Returns the first selected element ID, or null if nothing is selected. */
    getPrimaryId(): string | null {
        return this.selectedIds.size > 0 ? Array.from(this.selectedIds)[0] : null
    }

    // ── Selection mutations ───────────────────────────────────────────────────

    /**
     * Select a single element, clearing any previous selection unless
     * `additive` is true (i.e. Shift is held).
     */
    selectElement(elementId: string, additive = false): void {
        if (!additive) {
            this.selectedIds.clear()
        }
        this.selectedIds.add(elementId)
        this._syncToStore(elementId)
        this._applyFabricSelection()
    }

    /**
     * Deselect a single element.  If it was the primary selection the next
     * element in the set becomes primary.
     */
    deselectElement(elementId: string): void {
        this.selectedIds.delete(elementId)
        const next = this.getPrimaryId()
        this._syncToStore(next)
        this._applyFabricSelection()
    }

    /**
     * Toggle selection of an element (for Shift+click behaviour).
     */
    toggleSelection(elementId: string): void {
        if (this.selectedIds.has(elementId)) {
            this.deselectElement(elementId)
        } else {
            this.selectElement(elementId, /* additive */ true)
        }
    }

    /**
     * Clear all selected elements.
     */
    clearSelection(): void {
        this.selectedIds.clear()
        this._syncToStore(null)
        if (this.canvas) {
            this.canvas.discardActiveObject()
            this.canvas.renderAll()
        }
    }

    /**
     * Select all elements on the given slide.
     */
    selectAll(slideId: string): void {
        const { presentation } = usePresenterStore.getState()
        const slide = presentation.slides.find(s => s.id === slideId)
        if (!slide) return

        this.selectedIds.clear()
        slide.elements.forEach(el => this.selectedIds.add(el.id))

        const primary = this.getPrimaryId()
        this._syncToStore(primary)
        this._applyFabricSelectionAll()
    }

    // ── Fabric event handlers ─────────────────────────────────────────────────

    /**
     * Call this from the Fabric `selection:created` and `selection:updated`
     * events.  Translates Fabric's selection into SelectionManager state.
     */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    onFabricSelectionCreated(e: any, additive = false): void {
        const selected: FabricObject[] = e.selected ?? (e.target ? [e.target] : [])
        if (!additive) this.selectedIds.clear()
        selected.forEach((obj: FabricObject) => {
            if (obj.id) this.selectedIds.add(obj.id as string)
        })

        // Primary = the last object the user interacted with
        const activeObj = this.canvas?.getActiveObject()
        const primaryId = activeObj?.id ?? this.getPrimaryId()
        this._syncToStore(primaryId ?? null)
    }

    /**
     * Call this from the Fabric `selection:cleared` event.
     */
    onFabricSelectionCleared(): void {
        this.selectedIds.clear()
        this._syncToStore(null)
    }

    // ── Private helpers ───────────────────────────────────────────────────────

    /** Push the primary element ID into the Zustand store. */
    private _syncToStore(primaryId: string | null): void {
        const { setActiveElement, setSelectedElement } = usePresenterStore.getState()
        setActiveElement(primaryId)

        if (!primaryId) {
            setSelectedElement(null)
            return
        }

        // Build a SelectedElementVM from the Fabric object if available
        if (this.canvas) {
            const obj = this.canvas.getActiveObject()
            if (obj && (obj.id === primaryId || !obj.id)) {
                // Delegate to the existing fabricObjectToVM logic by firing the
                // store's setSelectedElement with data read directly from the
                // Fabric object.  We avoid duplicating the mapping here by
                // reading from the document model instead.
                const { presentation, activeSlideId } = usePresenterStore.getState()
                const slide = presentation.slides.find(s => s.id === activeSlideId)
                const el = slide?.elements.find(e => e.id === primaryId)
                if (el) {
                    setSelectedElement({
                        id: el.id,
                        type: el.type,
                        x: el.x,
                        y: el.y,
                        width: el.width,
                        height: el.height,
                        angle: el.rotation ?? 0,
                        opacity: el.opacity ?? 1,
                        fill: el.type === 'text' ? el.color : el.type === 'shape' ? el.fill : '',
                        stroke: el.type === 'shape' ? (el.stroke ?? '') : '',
                        strokeWidth: el.type === 'shape' ? (el.strokeWidth ?? 0) : 0,
                        fontSize: el.type === 'text' ? el.fontSize : 18,
                        fontFamily: el.type === 'text' ? el.fontFamily : 'Inter',
                        fontWeight: el.type === 'text' ? (el.fontWeight ?? 'normal') : 'normal',
                        fontStyle: el.type === 'text' ? (el.fontStyle ?? 'normal') : 'normal',
                        underline: el.type === 'text' ? (el.underline ?? false) : false,
                        textAlign: el.type === 'text' ? (el.textAlign ?? 'left') : 'left',
                    })
                }
            }
        }
    }

    /**
     * Make the Fabric canvas visually reflect `selectedIds` for single or
     * small-batch selections.
     */
    private _applyFabricSelection(): void {
        if (!this.canvas) return

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const allObjects: FabricObject[] = this.canvas.getObjects() as any[]
        const targets = allObjects.filter((o: FabricObject) =>
            o.id && this.selectedIds.has(o.id as string)
        )

        if (targets.length === 0) {
            this.canvas.discardActiveObject()
        } else if (targets.length === 1) {
            this.canvas.setActiveObject(targets[0])
        } else {
            // Multi-selection: wrap in ActiveSelection
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const ActiveSelection = (this.canvas.constructor as any).ActiveSelection
            if (ActiveSelection) {
                const group = new ActiveSelection(targets, { canvas: this.canvas })
                this.canvas.setActiveObject(group)
            }
        }

        this.canvas.renderAll()
    }

    /** Select all visible objects on the canvas. */
    private _applyFabricSelectionAll(): void {
        if (!this.canvas) return
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const allObjects = this.canvas.getObjects() as any[]
        if (!allObjects.length) { this.canvas.renderAll(); return }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const ActiveSelection = (this.canvas.constructor as any).ActiveSelection
        if (ActiveSelection && allObjects.length > 1) {
            const group = new ActiveSelection(allObjects, { canvas: this.canvas })
            this.canvas.setActiveObject(group)
        } else if (allObjects.length === 1) {
            this.canvas.setActiveObject(allObjects[0])
        }
        this.canvas.renderAll()
    }
}

/** Singleton instance shared across the editor session. */
export const selectionManager = new SelectionManager()
