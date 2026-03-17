/**
 * src/editor/utils/keyboardManager.ts
 *
 * KeyboardManager — global keyboard shortcut handler for the editor.
 *
 * Design principles:
 * ─────────────────
 * • All mutations go through the Zustand store — never directly to Fabric.
 * • Shortcuts are disabled when focus is inside a text input / editable area.
 * • A "canvas active" check prevents shortcuts firing in modals/menus.
 * • Clipboard is managed inside this module (plain JS object, not the system
 *   clipboard) to avoid async permission requirements.
 *
 * Usage:
 *   const km = new KeyboardManager()
 *   km.mount()           // attach listeners (call once on editor mount)
 *   km.unmount()         // detach listeners (call on editor unmount)
 */

import { v4 as uuidv4 } from 'uuid'
import { usePresenterStore } from '@/store/slideStore'
import type { SlideElement } from '@/document/elementModel'

/** Pixels to move per arrow key press (nudge) */
const NUDGE_SMALL = 1   // px — with Alt
const NUDGE_LARGE = 8   // px — normal
const NUDGE_SHIFT = 20  // px — with Shift

export class KeyboardManager {
    /** In-memory clipboard for copy/paste. */
    private clipboard: SlideElement | null = null

    private _onKeyDown = (e: KeyboardEvent) => this._handleKeyDown(e)

    // ── Lifecycle ─────────────────────────────────────────────────────────────

    mount(): void {
        window.addEventListener('keydown', this._onKeyDown)
    }

    unmount(): void {
        window.removeEventListener('keydown', this._onKeyDown)
    }

    // ── Shortcut handler ──────────────────────────────────────────────────────

    private _handleKeyDown(e: KeyboardEvent): void {
        // Never intercept shortcuts while typing in an input field or editable
        const target = e.target as HTMLElement
        if (
            target?.tagName === 'INPUT' ||
            target?.tagName === 'TEXTAREA' ||
            target?.isContentEditable
        ) return

        // Don't intercept if Fabric has an active text editing session
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const fabricCanvas = (window as any).__fabricCanvas
        if (fabricCanvas) {
            const activeObj = fabricCanvas.getActiveObject?.()
            if (activeObj?.isEditing) return
        }

        const ctrl = e.ctrlKey || e.metaKey
        const shift = e.shiftKey
        const alt = e.altKey
        const key  = e.key

        const store = usePresenterStore.getState()
        const { activeSlideId, activeElementId } = store

        // ─────────────────────────────────────────────────────────────────────
        // Ctrl + Z  — Undo
        // ─────────────────────────────────────────────────────────────────────
        if (ctrl && !shift && key === 'z') {
            e.preventDefault()
            store.undo()
            return
        }

        // ─────────────────────────────────────────────────────────────────────
        // Ctrl + Shift + Z  — Redo
        // ─────────────────────────────────────────────────────────────────────
        if (ctrl && shift && key === 'z') {
            e.preventDefault()
            store.redo()
            return
        }

        // ─────────────────────────────────────────────────────────────────────
        // Ctrl + Y  — Redo (Windows alternate)
        // ─────────────────────────────────────────────────────────────────────
        if (ctrl && !shift && key === 'y') {
            e.preventDefault()
            store.redo()
            return
        }

        // ─────────────────────────────────────────────────────────────────────
        // Ctrl + C  — Copy selected element
        // ─────────────────────────────────────────────────────────────────────
        if (ctrl && !shift && key === 'c') {
            if (activeElementId && activeSlideId) {
                const slide = store.presentation.slides.find(s => s.id === activeSlideId)
                const el = slide?.elements.find(e => e.id === activeElementId)
                if (el) {
                    // Deep clone so future edits don't affect the clipboard
                    this.clipboard = JSON.parse(JSON.stringify(el))
                }
            }
            return
        }

        // ─────────────────────────────────────────────────────────────────────
        // Ctrl + X  — Cut selected element
        // ─────────────────────────────────────────────────────────────────────
        if (ctrl && !shift && key === 'x') {
            if (activeElementId && activeSlideId) {
                const slide = store.presentation.slides.find(s => s.id === activeSlideId)
                const el = slide?.elements.find(e => e.id === activeElementId)
                if (el) {
                    this.clipboard = JSON.parse(JSON.stringify(el))
                    store.snapshot()
                    store.deleteElement(activeSlideId, activeElementId)
                    store.setActiveElement(null)
                }
            }
            e.preventDefault()
            return
        }

        // ─────────────────────────────────────────────────────────────────────
        // Ctrl + V  — Paste element
        // ─────────────────────────────────────────────────────────────────────
        if (ctrl && !shift && key === 'v') {
            if (this.clipboard && activeSlideId) {
                e.preventDefault()
                store.snapshot()
                const pasted: SlideElement = {
                    ...JSON.parse(JSON.stringify(this.clipboard)),
                    id: uuidv4(),
                    x: (this.clipboard.x ?? 0) + 20,
                    y: (this.clipboard.y ?? 0) + 20,
                }
                store.addElement(activeSlideId, pasted)
                store.setActiveElement(pasted.id)
            }
            return
        }

        // ─────────────────────────────────────────────────────────────────────
        // Ctrl + D  — Duplicate selected element
        // ─────────────────────────────────────────────────────────────────────
        if (ctrl && !shift && key === 'd') {
            e.preventDefault()
            if (activeElementId && activeSlideId) {
                store.snapshot()
                store.duplicateElement(activeSlideId, activeElementId)
            }
            return
        }

        // ─────────────────────────────────────────────────────────────────────
        // Ctrl + A  — Select all elements on the current slide
        // ─────────────────────────────────────────────────────────────────────
        if (ctrl && !shift && key === 'a') {
            e.preventDefault()
            if (activeSlideId) {
                // Delegate to SelectionManager for canvas sync
                import('@/editor/selection').then(({ selectionManager }) => {
                    selectionManager.selectAll(activeSlideId)
                })
            }
            return
        }

        // ─────────────────────────────────────────────────────────────────────
        // Delete / Backspace  — Delete selected element
        // ─────────────────────────────────────────────────────────────────────
        if (key === 'Delete' || key === 'Backspace') {
            if (activeElementId && activeSlideId) {
                e.preventDefault()
                store.snapshot()
                store.deleteElement(activeSlideId, activeElementId)
                store.setActiveElement(null)
                store.setSelectedElement(null)

                // Also remove from canvas
                if (fabricCanvas) {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const objects: any[] = fabricCanvas.getActiveObjects?.() ?? []
                    if (objects.length === 0) {
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        const all: any[] = fabricCanvas.getObjects?.() ?? []
                        const target = all.find((o: { id?: string }) => o.id === activeElementId)
                        if (target) fabricCanvas.remove(target)
                    } else {
                        objects.forEach((o: { id?: string }) => fabricCanvas.remove(o))
                    }
                    fabricCanvas.discardActiveObject?.()
                    fabricCanvas.renderAll?.()
                }
            }
            return
        }

        // ─────────────────────────────────────────────────────────────────────
        // Escape  — Deselect
        // ─────────────────────────────────────────────────────────────────────
        if (key === 'Escape') {
            store.setActiveElement(null)
            store.setSelectedElement(null)
            import('@/editor/selection').then(({ selectionManager }) => {
                selectionManager.clearSelection()
            })
            store.setActiveTool('select')
            return
        }

        // ─────────────────────────────────────────────────────────────────────
        // Arrow keys  — Nudge selected element
        // ─────────────────────────────────────────────────────────────────────
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) {
            if (!activeElementId || !activeSlideId) return

            const slide = store.presentation.slides.find(s => s.id === activeSlideId)
            const el = slide?.elements.find(e => e.id === activeElementId)
            if (!el) return

            e.preventDefault()

            const delta = alt ? NUDGE_SMALL : shift ? NUDGE_SHIFT : NUDGE_LARGE
            let dx = 0, dy = 0

            if (key === 'ArrowLeft')  dx = -delta
            if (key === 'ArrowRight') dx =  delta
            if (key === 'ArrowUp')    dy = -delta
            if (key === 'ArrowDown')  dy =  delta

            // Take a snapshot on first nudge in a series
            // (keyboard repeat fires many events; we only want one undo point)
            if (!this._nudgePending) {
                store.snapshot()
                this._nudgePending = true
                setTimeout(() => { this._nudgePending = false }, 500)
            }

            store.updateElement(activeSlideId, activeElementId, {
                x: (el.x ?? 0) + dx,
                y: (el.y ?? 0) + dy,
            })

            // Mirror the nudge on the fabric object for instant visual feedback
            if (fabricCanvas) {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const obj = fabricCanvas.getActiveObject?.() as any
                if (obj) {
                    obj.set({ left: (obj.left ?? 0) + dx, top: (obj.top ?? 0) + dy })
                    fabricCanvas.renderAll?.()
                }
            }
        }
    }

    /** True while we are in a rapid nudge sequence (prevents undo spam). */
    private _nudgePending = false
}

/** Singleton instance shared across the editor session. */
export const keyboardManager = new KeyboardManager()
