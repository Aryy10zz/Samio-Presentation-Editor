/**
 * src/editor/utils/geometry.ts
 *
 * Pure geometry helpers used across the editor engine.
 * No Fabric.js imports, no React, no store access — plain math.
 */

export interface BoundingBox {
    x: number
    y: number
    width: number
    height: number
}

/**
 * Returns true if point (px, py) lies within the bounding box.
 */
export function pointInBox(px: number, py: number, box: BoundingBox): boolean {
    return (
        px >= box.x &&
        px <= box.x + box.width &&
        py >= box.y &&
        py <= box.y + box.height
    )
}

/**
 * Returns true if two bounding boxes overlap (for multi-select lasso).
 */
export function boxesOverlap(a: BoundingBox, b: BoundingBox): boolean {
    return (
        a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y
    )
}

/**
 * Clamps a value between min and max.
 */
export function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value))
}

/**
 * Snaps a value to the nearest multiple of `grid`.
 */
export function snapToGrid(value: number, grid: number): number {
    if (grid <= 0) return value
    return Math.round(value / grid) * grid
}

/**
 * Returns the centre point of a bounding box.
 */
export function centre(box: BoundingBox): { cx: number; cy: number } {
    return { cx: box.x + box.width / 2, cy: box.y + box.height / 2 }
}

/**
 * Computes the union bounding box of multiple boxes — useful for
 * calculating the bounding rect of a multi-selection.
 */
export function unionBounds(boxes: BoundingBox[]): BoundingBox | null {
    if (!boxes.length) return null
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const b of boxes) {
        minX = Math.min(minX, b.x)
        minY = Math.min(minY, b.y)
        maxX = Math.max(maxX, b.x + b.width)
        maxY = Math.max(maxY, b.y + b.height)
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}
