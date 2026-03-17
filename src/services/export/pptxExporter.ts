/**
 * src/services/export/pptxExporter.ts
 *
 * PptxExporter — converts a Presentation Document Model into a PPTX binary.
 *
 * Export pipeline:
 * ────────────────
 *  1. Receive a `Presentation` from the Zustand store.
 *  2. Use `pptxgenjs` to build a PPTX file in memory:
 *       - Set slide size to match the editor's 760×427 canvas proportions.
 *       - For each slide, set the background color.
 *       - For each element on the slide:
 *           TextElement  → pptxgen slide.addText()
 *           ShapeElement → pptxgen slide.addShape()
 *           ImageElement → pptxgen slide.addImage() (embeds base64 data-URL)
 *  3. Return the PPTX as a `Buffer` for server-side streaming.
 *
 * Coordinate mapping:
 * ───────────────────
 *  Our canvas = 760 × 427 logical pixels.
 *  pptxgenjs uses INCHES for all positions/sizes.
 *
 *  We set the pptxgenjs slide to 10" × 5.625" (standard PowerPoint widescreen)
 *  and scale our px coordinates proportionally:
 *    x_inches = (el.x / CANVAS_W) * SLIDE_W_INCHES
 *
 * Supported element types:
 *   • TextElement  → text box with font, size, color, weight, style, align
 *   • ShapeElement → filled rect / circle / triangle with optional stroke
 *   • ImageElement → embedded raster image from presentation.assets
 *
 * NOTE: This module contains NO browser-specific APIs and is safe to import
 * in Next.js API routes (server-side).  Download triggering must be handled
 * by the caller (e.g. TopBar.tsx using fetch + URL.createObjectURL).
 */

import pptxgen from 'pptxgenjs'
import type { Presentation } from '@/document/presentationSchema'
import type {
    SlideElement,
    TextElement,
    ShapeElement,
    ImageElement,
} from '@/document/elementModel'

// ─── Coordinate helpers ───────────────────────────────────────────────────────

/** Our editor canvas dimensions in logical pixels. */
const CANVAS_W = 760
const CANVAS_H = 427

/** pptxgenjs slide dimensions in inches (widescreen 16:9). */
const SLIDE_W_IN = 10
const SLIDE_H_IN = 5.625

/** Convert canvas-px X to slide inches. */
function pxToInX(px: number): number {
    return (px / CANVAS_W) * SLIDE_W_IN
}

/** Convert canvas-px Y to slide inches. */
function pxToInY(px: number): number {
    return (px / CANVAS_H) * SLIDE_H_IN
}

/** Convert canvas-px width to slide inches. */
const pxToInW = pxToInX  // same scale factor
/** Convert canvas-px height to slide inches. */
const pxToInH = pxToInY  // same scale factor

// ─── Color helpers ────────────────────────────────────────────────────────────

/**
 * Normalize a CSS color string to a hex string without the `#` prefix — the
 * format expected by pptxgenjs.  Falls back to `1E1E2E` for unknown formats.
 */
function toHex(css: string | undefined, fallback = '1E1E2E'): string {
    if (!css) return fallback
    const clean = css.replace(/^#/, '')
    // Accept shorthand (#RGB → RRGGBB) and full (#RRGGBB)
    if (clean.length === 3) {
        return clean.split('').map(c => c + c).join('')
    }
    if (clean.length === 6 || clean.length === 8) return clean.slice(0, 6)
    return fallback
}

// ─── Element renderers ────────────────────────────────────────────────────────

/**
 * Add a TextElement to a pptxgenjs slide.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function addTextElement(slide: any, el: TextElement): void {
    const opts: pptxgen.TextPropsOptions = {
        x: pxToInX(el.x),
        y: pxToInY(el.y),
        w: pxToInW(el.width),
        h: pxToInH(el.height),
        fontSize: el.fontSize,
        fontFace: el.fontFamily ?? 'Calibri',
        color: toHex(el.color, 'F9FAFB'),
        bold: el.fontWeight === 'bold' || el.fontWeight === '700',
        italic: el.fontStyle === 'italic',
        underline: el.underline ? { style: 'sng' } : undefined,
        align: (el.textAlign as pptxgen.HAlign | undefined) ?? 'left',
        valign: 'middle',
        rotate: el.rotation ?? 0,
        wrap: true,
        fill: { type: 'none' },
    }
    slide.addText(el.content ?? '', opts)
}

/**
 * Add a ShapeElement to a pptxgenjs slide.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function addShapeElement(slide: any, el: ShapeElement, pptx: pptxgen): void {
    // Map our shapeType to pptxgenjs shape names
    let pptxShape: pptxgen.SHAPE_NAME
    switch (el.shapeType) {
        case 'circle':   pptxShape = pptx.ShapeType.ellipse;   break
        case 'triangle': pptxShape = pptx.ShapeType.triangle;  break
        case 'rect':
        default:         pptxShape = pptx.ShapeType.rect;      break
    }

    const fillHex = toHex(el.fill, 'DC2626')
    const hasStroke = el.stroke && el.stroke !== 'transparent' && el.strokeWidth && el.strokeWidth > 0

    const opts: pptxgen.ShapeProps = {
        x: pxToInX(el.x),
        y: pxToInY(el.y),
        w: pxToInW(el.width),
        h: pxToInH(el.height),
        rotate: el.rotation ?? 0,
        fill: { color: fillHex },
        line: hasStroke
            ? { color: toHex(el.stroke, '000000'), width: el.strokeWidth! }
            : { color: fillHex, width: 0 },
    }

    slide.addShape(pptxShape, opts)
}

/**
 * Add an ImageElement to a pptxgenjs slide.
 * Resolves the data-URL from the presentation's asset registry.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function addImageElement(slide: any, el: ImageElement, assetMap: Map<string, string>): void {
    const dataUrl = assetMap.get(el.assetId)
    if (!dataUrl) return   // asset missing, skip silently

    // pptxgenjs accepts data-URLs directly for the `data` property.
    // Format detection is handled internally from the MIME type.
    const opts: pptxgen.ImageProps = {
        x: pxToInX(el.x),
        y: pxToInY(el.y),
        w: pxToInW(el.width),
        h: pxToInH(el.height),
        rotate: el.rotation ?? 0,
        data: dataUrl,
        transparency: el.opacity != null ? Math.round((1 - el.opacity) * 100) : 0,
    }

    slide.addImage(opts)
}

// ─── Main export ─────────────────────────────────────────────────────────────

/**
 * Convert a `Presentation` document model to a PPTX binary and return it as
 * an `ArrayBuffer`.
 *
 * ✅ Server-safe: no Blob, no document, no URL — just ArrayBuffer.
 *
 * @param presentation  The `Presentation` object from the Zustand store.
 * @returns             The PPTX file as an `ArrayBuffer`.
 */
export async function exportPresentationToPptx(
    presentation: Presentation
): Promise<ArrayBuffer> {
    const pptx = new pptxgen()

    // ── Presentation metadata ─────────────────────────────────────────────
    pptx.title   = presentation.title ?? 'Presentation'
    pptx.subject = 'Created with MyPowerPoint'
    pptx.author  = 'MyPowerPoint Editor'

    // ── Slide dimensions — match our 760×427 canvas proportions ──────────
    // pptxgenjs default is 10" × 5.625" (widescreen) which matches our ratio.
    pptx.defineLayout({ name: 'CUSTOM', width: SLIDE_W_IN, height: SLIDE_H_IN })
    pptx.layout = 'CUSTOM'

    // ── Build asset map: assetId → data-URL ──────────────────────────────
    const assetMap = new Map<string, string>()
    for (const asset of presentation.assets) {
        assetMap.set(asset.id, asset.url)
    }

    // ── Render each slide ─────────────────────────────────────────────────
    for (const modelSlide of presentation.slides) {
        const slide = pptx.addSlide()

        // Background color
        if (modelSlide.background) {
            slide.background = { color: toHex(modelSlide.background, '1E1E2E') }
        }

        // Render elements in Document Model order (z-order: first = bottom)
        for (const el of modelSlide.elements) {
            try {
                renderElement(slide, el, assetMap, pptx)
            } catch (err) {
                // Log and skip broken elements to prevent the whole export failing
                console.warn(`[pptxExporter] Skipping element ${el.id}:`, err)
            }
        }
    }

    // ── Serialise to ArrayBuffer ──────────────────────────────────────────
    // pptxgenjs write('arraybuffer') returns a Promise<ArrayBuffer>
    const result = await pptx.write({ outputType: 'arraybuffer' })
    return result as ArrayBuffer
}

/**
 * Dispatch a single `SlideElement` to the correct add-function.
 */
function renderElement(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    slide: any,
    el: SlideElement,
    assetMap: Map<string, string>,
    pptx: pptxgen
): void {
    switch (el.type) {
        case 'text':  addTextElement(slide, el as TextElement);                      return
        case 'shape': addShapeElement(slide, el as ShapeElement, pptx);              return
        case 'image': addImageElement(slide, el as ImageElement, assetMap);          return
        default:      console.warn('[pptxExporter] Unknown element type:', el);      return
    }
}
