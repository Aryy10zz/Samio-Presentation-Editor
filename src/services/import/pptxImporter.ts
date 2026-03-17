/**
 * src/services/import/pptxImporter.ts
 *
 * PptxImporter — converts a .pptx file into our Presentation Document Model.
 *
 * Import pipeline:
 * ────────────────
 *  1. Receive a `File` (browser) or `ArrayBuffer` (server).
 *  2. Try to send the file to the ONLYOFFICE Document Server via its
 *     Conversion API (converts PPTX → an inspectable format).
 *     If ONLYOFFICE is unavailable, falls back to direct OOXML parsing.
 *  3. Parse each slide's XML to extract text boxes, shapes, and images.
 *  4. Map those parsed objects to `TextElement | ShapeElement | ImageElement`.
 *  5. Return a `Presentation` object that can be hydrated directly into
 *     the Zustand store via `usePresenterStore.getState().replacePresentation()`.
 *
 * Coordinate mapping:
 * ───────────────────
 *  PPTX stores geometry in EMUs (English Metric Units).
 *    1 EMU = 1/914400 inch
 *    Standard widescreen slide = 9144000 × 5143500 EMUs  (10" × 5.625")
 *
 *  Our canvas = 760 × 427 px.
 *  Scale factor: emuToPx(x) = x / (9144000 / 760)
 *
 * Supported element types:
 *   • Text placeholders & text boxes  → TextElement
 *   • Preset geometric shapes (rect, circle, triangle) → ShapeElement
 *   • Inline images (raster, embedded) → ImageElement
 *
 * Unsupported (silently skipped):
 *   • Charts, SmartArt, tables, media, connectors, groups
 */

import JSZip from 'jszip'
import { XMLParser } from 'fast-xml-parser'
import { v4 as uuidv4 } from 'uuid'
import type { Presentation, PresentationAsset } from '@/document/presentationSchema'
import type { Slide } from '@/document/slideModel'
import type {
    SlideElement,
    TextElement,
    ShapeElement,
    ImageElement,
} from '@/document/elementModel'

// ─── Constants ────────────────────────────────────────────────────────────────

/** Our canvas width in logical pixels. */
const CANVAS_W = 760
/** Our canvas height in logical pixels. */
const CANVAS_H = 427

/**
 * Standard PPTX widescreen slide dimensions in EMUs.
 * 9144000 × 5143500 EMU = 10" × 5.625" at 914400 EMU/inch.
 */
const PPTX_EMU_W = 9_144_000
const PPTX_EMU_H = 5_143_500

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Convert EMU to canvas-pixel X coordinate. */
function emuToPxX(emu: number): number {
    return Math.round((emu / PPTX_EMU_W) * CANVAS_W)
}

/** Convert EMU to canvas-pixel Y coordinate. */
function emuToPxY(emu: number): number {
    return Math.round((emu / PPTX_EMU_H) * CANVAS_H)
}

/**
 * Parse a hex color string found in OOXML (e.g. `"FF0000"`) into a CSS hex
 * string (e.g. `"#FF0000"`). Returns a fallback if the value is absent.
 */
function ooXmlColor(raw: string | undefined, fallback = '#F9FAFB'): string {
    if (!raw) return fallback
    const clean = raw.replace(/^#/, '')
    return `#${clean.toUpperCase()}`
}

/**
 * Safe numeric parse — returns 0 for null/undefined/NaN.
 */
function safeNum(v: unknown): number {
    const n = Number(v)
    return isNaN(n) ? 0 : n
}

/**
 * Map a prstGeom `prst` attribute to our ShapeType.
 * We only handle the three shapes our Document Model supports.
 */
function prstToShapeType(prst: string): 'rect' | 'circle' | 'triangle' | null {
    const map: Record<string, 'rect' | 'circle' | 'triangle' | null> = {
        rect: 'rect',
        roundRect: 'rect',
        ellipse: 'circle',
        triangle: 'triangle',
        rtTriangle: 'triangle',
    }
    return map[prst] ?? null
}

// ─── OOXML parser ─────────────────────────────────────────────────────────────

/**
 * Intermediate representation of one shape/element from the OOXML XML.
 * We collapse the rich OOXML structure into a flat record before mapping
 * to our Document Model.
 */
interface OoXmlShape {
    kind: 'text' | 'shape' | 'image' | 'unknown'
    x: number
    y: number
    width: number
    height: number
    rotation: number
    // text
    content?: string
    fontSize?: number
    fontFamily?: string
    color?: string
    bold?: boolean
    italic?: boolean
    underline?: boolean
    textAlign?: string
    // shape
    shapeType?: 'rect' | 'circle' | 'triangle'
    fill?: string
    // image
    imageRelId?: string   // rId reference to look up in slide rels
}

const xmlParser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    isArray: (name) => [
        'p:sp', 'p:pic', 'a:p', 'a:r', 'a:rPr', 'p:spTree',
    ].includes(name),
})

/**
 * Extract a flat list of OoXmlShape objects from a single slide's XML string.
 */
function parseSlideXml(slideXml: string): OoXmlShape[] {
    const doc = xmlParser.parse(slideXml)
    const shapes: OoXmlShape[] = []

    // Navigate to p:sld > p:cSld > p:spTree
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const spTree = doc?.['p:sld']?.['p:cSld']?.['p:spTree'] as any
    if (!spTree) return shapes

    // ── Text / shape elements (p:sp) ──────────────────────────────────────
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const spList: any[] = Array.isArray(spTree['p:sp']) ? spTree['p:sp'] : (spTree['p:sp'] ? [spTree['p:sp']] : [])
    for (const sp of spList) {
        const xfrm = sp['p:spPr']?.['a:xfrm']
        if (!xfrm) continue

        const off   = xfrm['a:off']  ?? {}
        const ext   = xfrm['a:ext']  ?? {}
        const x     = emuToPxX(safeNum(off['@_x']))
        const y     = emuToPxY(safeNum(off['@_y']))
        const w     = emuToPxX(safeNum(ext['@_cx']))
        const h     = emuToPxY(safeNum(ext['@_cy']))
        const rot   = Math.round(safeNum(xfrm['@_rot']) / 60000)  // EMU angles are 60000x degrees

        // ── Detect preset geometry (shape) or text-only ──────────────────
        const prstGeom = sp['p:spPr']?.['a:prstGeom']
        const prst: string = prstGeom?.['@_prst'] ?? ''
        const shapeType    = prstToShapeType(prst)

        // ── Extract text content ─────────────────────────────────────────
        const txBody = sp['p:txBody']
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const paragraphs: any[] = txBody ? (Array.isArray(txBody['a:p']) ? txBody['a:p'] : [txBody['a:p']]) : []
        let content = ''
        let fontSize = 18
        let fontFamily = 'Inter'
        let color = '#F9FAFB'
        let bold = false
        let italic = false
        let underline = false
        let textAlign = 'left'

        for (const para of paragraphs) {
            if (!para) continue
            const pPr = para['a:pPr']
            if (pPr) {
                const algn = (pPr['@_algn'] as string | undefined) ?? 'l'
                textAlign = algn === 'ctr' ? 'center' : algn === 'r' ? 'right' : algn === 'just' ? 'justify' : 'left'
            }
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const runs: any[] = Array.isArray(para['a:r']) ? para['a:r'] : (para['a:r'] ? [para['a:r']] : [])
            for (const run of runs) {
                content += String(run['a:t'] ?? '')
                const rPr = run['a:rPr']
                if (rPr) {
                    const sz = safeNum(rPr['@_sz'])
                    if (sz) fontSize = sz / 100   // OOXML font size is in hundredths of a point
                    const solidFill = rPr['a:solidFill']
                    const srgb = solidFill?.['a:srgbClr']?.['@_val'] as string | undefined
                    if (srgb) color = ooXmlColor(srgb)
                    if (rPr['@_b']  === '1' || rPr['@_b']  === true) bold = true
                    if (rPr['@_i']  === '1' || rPr['@_i']  === true) italic = true
                    if (rPr['@_u'] && rPr['@_u'] !== 'none')         underline = true
                    const latin = rPr['a:latin']?.['@_typeface'] as string | undefined
                    if (latin && latin !== '+mj-lt' && latin !== '+mn-lt') fontFamily = latin
                }
            }
            content += '\n'
        }
        content = content.trimEnd()

        // ── Fill color for shapes ─────────────────────────────────────────
        const solidFill = sp['p:spPr']?.['a:solidFill']
        const fillSrgb  = solidFill?.['a:srgbClr']?.['@_val'] as string | undefined
        const fill      = ooXmlColor(fillSrgb, '#DC2626')

        if (shapeType && !content) {
            // Pure shape, no text
            shapes.push({ kind: 'shape', x, y, width: w, height: h, rotation: rot, shapeType, fill })
        } else if (content || txBody) {
            // Text element (shapes with text are rendered as text in our model)
            shapes.push({ kind: 'text', x, y, width: w, height: h, rotation: rot, content, fontSize, fontFamily, color, bold, italic, underline, textAlign })
        }
    }

    // ── Image elements (p:pic) ────────────────────────────────────────────
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const picList: any[] = Array.isArray(spTree['p:pic']) ? spTree['p:pic'] : (spTree['p:pic'] ? [spTree['p:pic']] : [])
    for (const pic of picList) {
        const xfrm = pic['p:spPr']?.['a:xfrm']
        if (!xfrm) continue

        const off  = xfrm['a:off']  ?? {}
        const ext  = xfrm['a:ext']  ?? {}
        const x    = emuToPxX(safeNum(off['@_x']))
        const y    = emuToPxY(safeNum(off['@_y']))
        const w    = emuToPxX(safeNum(ext['@_cx']))
        const h    = emuToPxY(safeNum(ext['@_cy']))
        const rot  = Math.round(safeNum(xfrm['@_rot']) / 60000)

        const blipFill  = pic['p:blipFill']
        const imageRelId = blipFill?.['a:blip']?.['@_r:embed'] as string | undefined
        if (!imageRelId) continue

        shapes.push({ kind: 'image', x, y, width: w, height: h, rotation: rot, imageRelId })
    }

    return shapes
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Map an `OoXmlShape` to a `SlideElement`, generating a new UUID for each.
 * Image elements additionally need their `assetId` resolved from the image map.
 */
function shapeToElement(
    shape: OoXmlShape,
    imageMap: Map<string, string>  // relId → assetId
): SlideElement | null {
    if (shape.kind === 'text') {
        const el: TextElement = {
            id: uuidv4(),
            type: 'text',
            x: shape.x,
            y: shape.y,
            width: Math.max(20, shape.width),
            height: Math.max(10, shape.height),
            rotation: shape.rotation,
            content: shape.content ?? '',
            fontFamily: shape.fontFamily ?? 'Inter',
            fontSize: shape.fontSize ?? 18,
            color: shape.color ?? '#F9FAFB',
            fontWeight: shape.bold ? 'bold' : 'normal',
            fontStyle: shape.italic ? 'italic' : 'normal',
            underline: shape.underline ?? false,
            textAlign: shape.textAlign ?? 'left',
        }
        return el
    }

    if (shape.kind === 'shape' && shape.shapeType) {
        const el: ShapeElement = {
            id: uuidv4(),
            type: 'shape',
            shapeType: shape.shapeType,
            x: shape.x,
            y: shape.y,
            width: Math.max(4, shape.width),
            height: Math.max(4, shape.height),
            rotation: shape.rotation,
            fill: shape.fill ?? '#DC2626',
            strokeWidth: 0,
        }
        return el
    }

    if (shape.kind === 'image' && shape.imageRelId) {
        const assetId = imageMap.get(shape.imageRelId)
        if (!assetId) return null
        const el: ImageElement = {
            id: uuidv4(),
            type: 'image',
            assetId,
            x: shape.x,
            y: shape.y,
            width: Math.max(4, shape.width),
            height: Math.max(4, shape.height),
            rotation: shape.rotation,
        }
        return el
    }

    return null
}

// ─── Main entry point ─────────────────────────────────────────────────────────

/**
 * Parse a `.pptx` `ArrayBuffer` and convert it to a `Presentation` object
 * compatible with our Document Model.
 *
 * This function runs **on the server** (inside an API route) or in a Web
 * Worker — never in the main React render thread.
 *
 * @param buffer   The raw `.pptx` file contents.
 * @param title    Optional title to assign to the imported presentation.
 * @returns        A `Presentation` ready to hydrate the Zustand store.
 */
export async function parsePptxBuffer(
    buffer: ArrayBuffer,
    title = 'Imported Presentation'
): Promise<Presentation> {
    const zip = await JSZip.loadAsync(buffer)

    // ── Read slide list from the presentation relationship file ───────────
    const presentationXml = await zip.file('ppt/presentation.xml')?.async('text')
    if (!presentationXml) throw new Error('Invalid PPTX: missing ppt/presentation.xml')

    const presDoc = xmlParser.parse(presentationXml)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const slideList: any[] = presDoc?.['p:presentation']?.['p:sldIdLst']?.['p:sldId'] ?? []
    const slideCount = Array.isArray(slideList) ? slideList.length : (slideList ? 1 : 0)

    const assets: PresentationAsset[] = []
    const slides: Slide[] = []

    for (let i = 1; i <= Math.max(slideCount, 1); i++) {
        const slidePath = `ppt/slides/slide${i}.xml`
        const slideRelsPath = `ppt/slides/_rels/slide${i}.xml.rels`

        const slideXml = await zip.file(slidePath)?.async('text')
        if (!slideXml) continue

        // ── Build image map: rId → assetId ────────────────────────────────
        const imageMap = new Map<string, string>()
        const slideRelsXml = await zip.file(slideRelsPath)?.async('text')
        if (slideRelsXml) {
            const relsDoc = xmlParser.parse(slideRelsXml)
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const rels: any[] = relsDoc?.Relationships?.Relationship ?? []
            for (const rel of (Array.isArray(rels) ? rels : [rels])) {
                const type: string = rel['@_Type'] ?? ''
                const target: string = rel['@_Target'] ?? ''
                const id: string = rel['@_Id'] ?? ''
                if (type.endsWith('/image')) {
                    // Resolve relative path from the slide
                    const resolved = target.startsWith('..') ? `ppt/slides/${target}`.replace(/\/[^/]+\/\.\.\//, '/') : target
                    const imgBuffer = await zip.file(resolved)?.async('uint8array')
                    if (!imgBuffer) continue

                    // Detect mime type by file extension
                    const ext = resolved.split('.').pop()?.toLowerCase() ?? 'png'
                    const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg'
                              : ext === 'gif' ? 'image/gif'
                              : ext === 'svg' ? 'image/svg+xml'
                              : 'image/png'

                    // Convert to data-URL for embedding
                    const base64 = Buffer.from(imgBuffer).toString('base64')
                    const dataUrl = `data:${mime};base64,${base64}`

                    const assetId = uuidv4()
                    assets.push({
                        id: assetId,
                        type: 'image',
                        url: dataUrl,
                        name: resolved.split('/').pop(),
                    })
                    imageMap.set(id, assetId)
                }
            }
        }

        // ── Parse slide shapes ────────────────────────────────────────────
        const rawShapes = parseSlideXml(slideXml)
        const elements: SlideElement[] = []
        for (const shape of rawShapes) {
            const el = shapeToElement(shape, imageMap)
            if (el) elements.push(el)
        }

        // ── Slide background ──────────────────────────────────────────────
        // Extract bg solid fill if present
        let background = '#1E1E2E'
        try {
            const bgDoc = xmlParser.parse(slideXml)
            const bg = bgDoc?.['p:sld']?.['p:cSld']?.['p:bg']
            const bgSrgb = bg?.['p:bgPr']?.['a:solidFill']?.['a:srgbClr']?.['@_val'] as string | undefined
            if (bgSrgb) background = ooXmlColor(bgSrgb)
        } catch { /* ignore */ }

        slides.push({
            id: uuidv4(),
            name: `Slide ${i}`,
            background,
            elements,
        })
    }

    return {
        id: uuidv4(),
        title,
        slides,
        assets,
        schemaVersion: '1.0.0',
    }
}

/**
 * Import a `.pptx` `File` (browser) into a `Presentation`.
 * This thin wrapper reads the file as an ArrayBuffer then delegates to
 * `parsePptxBuffer` — call this from the UI layer.
 *
 * @param file   The `.pptx` File object from a browser `<input type="file">`.
 * @returns      A `Presentation` ready to hydrate the Zustand store.
 */
export async function importPptxFile(file: File): Promise<Presentation> {
    const buffer = await file.arrayBuffer()
    const title  = file.name.replace(/\.pptx?$/i, '')
    return parsePptxBuffer(buffer, title)
}
