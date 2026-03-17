/**
 * src/editor/utils/snapManager.ts
 *
 * SnapManager — alignment snapping assistance for element transformations.
 *
 * Design principles:
 * ─────────────────
 * • Snap logic runs DURING dragging/resizing (object:moving) and produces a
 *   corrected {x, y} position.
 * • Visual guide lines are drawn onto the Fabric canvas as temporary Line
 *   objects that are removed once the drag ends.
 * • The Document Model is never modified until the drag ends — snap adjustments
 *   are applied directly to the Fabric object so they feel instant.
 * • Snapping does NOT modify the Document Model during the drag; only the
 *   final object:modified write-back (via TransformController) does.
 *
 * Features:
 *   • Snap to slide edges (left, right, top, bottom)
 *   • Snap to slide centre (horizontal and vertical)
 *   • Snap to other element edges
 *
 * Usage:
 *   const sm = snapManager           // singleton
 *   sm.attachCanvas(fabricCanvas)
 *   // In object:moving event:
 *   sm.onObjectMoving(e)
 *   // In object:modified / mouse:up event:
 *   sm.clearGuides()
 */

const SNAP_THRESHOLD = 6   // px — distance within which snapping is applied
const SLIDE_W        = 760
const SLIDE_H        = 427

const GUIDE_COLOR    = '#DC2626'  // red guide lines
const GUIDE_WIDTH    = 1
const GUIDE_DASH     = [4, 4]

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FabricCanvas = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FabricObject = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FabricLib    = any

export class SnapManager {
    private canvas: FabricCanvas | null = null
    private fabric: FabricLib | null = null
    /** Currently drawn guide line objects. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    private guides: any[] = []

    private _onMoving  = (e: { target: FabricObject }) => this._handleMoving(e)
    private _onModified = () => this.clearGuides()
    private _onMouseUp  = () => this.clearGuides()

    // ── Lifecycle ─────────────────────────────────────────────────────────────

    attachCanvas(canvas: FabricCanvas, fabric: FabricLib): void {
        if (this.canvas) this.detachCanvas()
        this.canvas = canvas
        this.fabric = fabric

        canvas.on('object:moving',    this._onMoving)
        canvas.on('object:modified',  this._onModified)
        canvas.on('mouse:up',         this._onMouseUp)
    }

    detachCanvas(): void {
        if (!this.canvas) return
        this.canvas.off('object:moving',   this._onMoving)
        this.canvas.off('object:modified', this._onModified)
        this.canvas.off('mouse:up',        this._onMouseUp)
        this.clearGuides()
        this.canvas = null
        this.fabric = null
    }

    /** Remove all temporary guide lines from the canvas. */
    clearGuides(): void {
        if (!this.canvas) return
        this.guides.forEach(g => this.canvas!.remove(g))
        this.guides = []
        this.canvas.renderAll()
    }

    // ── Internal ──────────────────────────────────────────────────────────────

    private _handleMoving(e: { target: FabricObject }): void {
        const obj = e.target
        if (!obj || !this.canvas) return

        const left   = obj.left  ?? 0
        const top    = obj.top   ?? 0
        const width  = obj.getScaledWidth?.()  ?? obj.width  ?? 0
        const height = obj.getScaledHeight?.() ?? obj.height ?? 0
        const right  = left + width
        const bottom = top  + height
        const cx     = left + width  / 2
        const cy     = top  + height / 2

        let snapX    = left
        let snapY    = top
        const drawnGuides: Array<{ x1: number; y1: number; x2: number; y2: number }> = []

        // Compute all candidate snap lines
        const hLines = this._computeHSnaps()
        const vLines = this._computeVSnaps()

        // ── Snap horizontal guides (affect Y) ──────────────────────────────
        let bestH = SNAP_THRESHOLD + 1
        hLines.forEach(hy => {
            // Top edge
            if (Math.abs(top - hy) < bestH)    { bestH = Math.abs(top - hy);    snapY = hy;             drawnGuides.push({ x1: 0, y1: hy, x2: SLIDE_W, y2: hy }) }
            // Bottom edge
            if (Math.abs(bottom - hy) < bestH) { bestH = Math.abs(bottom - hy); snapY = hy - height;    drawnGuides.push({ x1: 0, y1: hy, x2: SLIDE_W, y2: hy }) }
            // Centre
            if (Math.abs(cy - hy) < bestH)     { bestH = Math.abs(cy - hy);     snapY = hy - height / 2; drawnGuides.push({ x1: 0, y1: hy, x2: SLIDE_W, y2: hy }) }
        })

        // ── Snap vertical guides (affect X) ───────────────────────────────
        let bestV = SNAP_THRESHOLD + 1
        vLines.forEach(vx => {
            // Left edge
            if (Math.abs(left - vx) < bestV)  { bestV = Math.abs(left - vx);  snapX = vx;             drawnGuides.push({ x1: vx, y1: 0, x2: vx, y2: SLIDE_H }) }
            // Right edge
            if (Math.abs(right - vx) < bestV) { bestV = Math.abs(right - vx); snapX = vx - width;     drawnGuides.push({ x1: vx, y1: 0, x2: vx, y2: SLIDE_H }) }
            // Centre
            if (Math.abs(cx - vx) < bestV)    { bestV = Math.abs(cx - vx);    snapX = vx - width / 2; drawnGuides.push({ x1: vx, y1: 0, x2: vx, y2: SLIDE_H }) }
        })

        // Apply snap position to the Fabric object directly (no store write)
        obj.set({ left: snapX, top: snapY })

        // Redraw guides
        this._clearGuideLines()
        drawnGuides.forEach(g => this._drawGuide(g.x1, g.y1, g.x2, g.y2))
    }

    /** All horizontal (Y-axis) lines to snap to. */
    private _computeHSnaps(): number[] {
        const lines: number[] = [
            0,           // top edge
            SLIDE_H,     // bottom edge
            SLIDE_H / 2, // slide centre
        ]

        // Other elements' edges
        const { presentation, activeSlideId } = require('@/store/slideStore').usePresenterStore.getState()
        const slide = presentation.slides.find((s: { id: string }) => s.id === activeSlideId)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        slide?.elements.forEach((el: any) => {
            lines.push(el.y, el.y + el.height, el.y + el.height / 2)
        })

        return lines
    }

    /** All vertical (X-axis) lines to snap to. */
    private _computeVSnaps(): number[] {
        const lines: number[] = [
            0,           // left edge
            SLIDE_W,     // right edge
            SLIDE_W / 2, // slide centre
        ]

        const { presentation, activeSlideId } = require('@/store/slideStore').usePresenterStore.getState()
        const slide = presentation.slides.find((s: { id: string }) => s.id === activeSlideId)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        slide?.elements.forEach((el: any) => {
            lines.push(el.x, el.x + el.width, el.x + el.width / 2)
        })

        return lines
    }

    private _clearGuideLines(): void {
        if (!this.canvas) return
        this.guides.forEach(g => this.canvas!.remove(g))
        this.guides = []
    }

    private _drawGuide(x1: number, y1: number, x2: number, y2: number): void {
        if (!this.canvas || !this.fabric) return
        const line = new this.fabric.Line([x1, y1, x2, y2], {
            stroke: GUIDE_COLOR,
            strokeWidth: GUIDE_WIDTH,
            strokeDashArray: GUIDE_DASH,
            selectable: false,
            evented: false,
            opacity: 0.75,
        })
        this.guides.push(line)
        this.canvas.add(line)
        this.canvas.renderAll()
    }
}

/** Singleton instance shared across the editor session. */
export const snapManager = new SnapManager()
