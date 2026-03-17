/**
 * elementModel.ts
 *
 * Defines the Document Model for individual slide elements.
 * This is the single source of truth for element data — Fabric.js reads FROM
 * this model and writes back TO it. It must never contain Fabric.js-specific
 * constructs so it can later be mapped to/from PPTX, JSON or other formats.
 */

// ─── Discriminated union tag for all supported element types ────────────────

export type ElementType = 'text' | 'shape' | 'image'

// ─── Shape subtypes (for ShapeElement) ──────────────────────────────────────

export type ShapeType = 'rect' | 'circle' | 'triangle'

// ─── Base Element ────────────────────────────────────────────────────────────
//
// All elements on a slide share this common structure.
// Coordinates are in slide-space pixels (logical, not canvas pixels).

export interface BaseElement {
    /** Unique element identifier (UUID). */
    id: string

    /** Discriminant tag used by TypeScript to narrow the union. */
    type: ElementType

    /** Left edge of the element's bounding box, in slide-space pixels. */
    x: number

    /** Top edge of the element's bounding box, in slide-space pixels. */
    y: number

    /** Width of the element's bounding box, in slide-space pixels. */
    width: number

    /** Height of the element's bounding box, in slide-space pixels. */
    height: number

    /** Clockwise rotation in degrees. Defaults to 0. */
    rotation?: number

    /**
     * Stacking order relative to other elements in the slide.
     * Higher values appear on top. Defaults to 0.
     */
    zIndex?: number

    /** Element-level opacity in the range 0–1. Defaults to 1. */
    opacity?: number
}

// ─── Text Element ────────────────────────────────────────────────────────────

export interface TextElement extends BaseElement {
    type: 'text'

    /** The plain-text (or eventually rich-text) content of the element. */
    content: string

    /** CSS font-family string, e.g. 'Inter', 'Roboto'. */
    fontFamily: string

    /** Font size in points. */
    fontSize: number

    /** Text color as a CSS colour string, e.g. '#F9FAFB'. */
    color: string

    /** Font weight as a CSS string, e.g. 'normal', 'bold', '700'. */
    fontWeight?: string

    /** Font style: 'normal' | 'italic'. */
    fontStyle?: string

    /** Whether the text is underlined. */
    underline?: boolean

    /** CSS text-align value: 'left' | 'center' | 'right' | 'justify'. */
    textAlign?: string
}

// ─── Shape Element ───────────────────────────────────────────────────────────

export interface ShapeElement extends BaseElement {
    type: 'shape'

    /** The specific geometric shape to render. */
    shapeType: ShapeType

    /** Fill colour as a CSS colour string. */
    fill: string

    /** Stroke (border) colour as a CSS colour string. Empty string = no stroke. */
    stroke?: string

    /** Stroke width in pixels. */
    strokeWidth?: number

    /** Corner radius for rects, in pixels. */
    borderRadius?: number
}

// ─── Image Element ───────────────────────────────────────────────────────────

export interface ImageElement extends BaseElement {
    type: 'image'

    /**
     * References a `PresentationAsset.id` in `Presentation.assets`.
     * The renderer resolves the actual URL from the asset registry.
     */
    assetId: string
}

// ─── Discriminated Union ─────────────────────────────────────────────────────

/**
 * A SlideElement is one of the concrete element types.
 * TypeScript will narrow the type automatically after checking `element.type`.
 */
export type SlideElement = TextElement | ShapeElement | ImageElement
