/**
 * src/editor/rendering/elementFactory.ts
 *
 * elementFactory — the single place where Document Model elements are
 * converted into Fabric.js objects, and where Fabric objects are translated
 * back into Document Model patches.
 *
 * Isolation of this logic here (rather than inside the React component) means:
 *   • It can be unit-tested without a browser.
 *   • It can be reused by off-screen rendering (export, PresentationMode, thumbnails).
 *   • FabricCanvas.tsx stays a thin wiring layer.
 */

import { usePresenterStore } from '@/store/slideStore'
import type {
    SlideElement,
    TextElement,
    ShapeElement,
    ImageElement,
} from '@/document/elementModel'

const DEFAULT_FONT = 'Inter'
const RED = '#DC2626'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FabricLib = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FabricObject = any

// ─── Document Model → Fabric ──────────────────────────────────────────────────

/**
 * Convert a single SlideElement into a Fabric.js object.
 * Returns null if the element cannot be rendered (e.g. missing image asset).
 */
export async function elementToFabricObject(
    el: SlideElement,
    fabric: FabricLib
): Promise<FabricObject | null> {
    const base = {
        left: el.x,
        top: el.y,
        width: el.width,
        height: el.height,
        angle: el.rotation ?? 0,
        opacity: el.opacity ?? 1,
        id: el.id,          // tag so we can map back to document model
        selectable: true,
        evented: true,
        hasControls: true,
        hasBorders: true,
        strokeUniform: true,
    }

    if (el.type === 'text') {
        const t = el as TextElement
        return new fabric.Textbox(t.content || 'Text', {
            ...base,
            fontSize: t.fontSize,
            fontFamily: t.fontFamily || DEFAULT_FONT,
            fill: t.color,
            fontWeight: t.fontWeight ?? 'normal',
            fontStyle: t.fontStyle ?? 'normal',
            underline: t.underline ?? false,
            textAlign: t.textAlign ?? 'left',
            editable: true,
        })
    }

    if (el.type === 'shape') {
        const s = el as ShapeElement
        const shapeBase = {
            ...base,
            fill: s.fill,
            stroke: s.stroke ?? 'transparent',
            strokeWidth: s.strokeWidth ?? 0,
        }
        if (s.shapeType === 'rect') {
            return new fabric.Rect({ ...shapeBase, rx: s.borderRadius ?? 4, ry: s.borderRadius ?? 4 })
        }
        if (s.shapeType === 'circle') {
            return new fabric.Circle({ ...shapeBase, radius: el.width / 2 })
        }
        if (s.shapeType === 'triangle') {
            return new fabric.Triangle(shapeBase)
        }
    }

    if (el.type === 'image') {
        const img = el as ImageElement
        const asset = usePresenterStore.getState().presentation.assets.find(
            a => a.id === img.assetId
        )
        if (!asset?.url) return null
        return new Promise<FabricObject>(resolve => {
            fabric.Image.fromURL(asset.url, (fabricImg: FabricObject) => {
                fabricImg.set(base)
                resolve(fabricImg)
            })
        })
    }

    return null
}

// ─── Fabric → Document Model ──────────────────────────────────────────────────

/**
 * Extract a Document Model patch from a Fabric.js object.
 * Only geometry + type-specific style fields are extracted.
 * Does NOT write to the store — callers decide when to commit.
 */
export function fabricObjectToPatch(obj: FabricObject): Partial<SlideElement> {
    const base: Partial<SlideElement> = {
        x: Math.round(obj.left ?? 0),
        y: Math.round(obj.top ?? 0),
        width: Math.round(obj.getScaledWidth?.() ?? obj.width ?? 100),
        height: Math.round(obj.getScaledHeight?.() ?? obj.height ?? 100),
        rotation: Math.round(obj.angle ?? 0),
        opacity: obj.opacity ?? 1,
    }

    if (obj.type === 'textbox' || obj.type === 'i-text' || obj.type === 'text') {
        return {
            ...base,
            content: obj.text ?? '',
            color: typeof obj.fill === 'string' ? obj.fill : '#F9FAFB',
            fontFamily: obj.fontFamily ?? DEFAULT_FONT,
            fontSize: obj.fontSize ?? 18,
            fontWeight: String(obj.fontWeight ?? 'normal'),
            fontStyle: obj.fontStyle ?? 'normal',
            underline: obj.underline ?? false,
            textAlign: obj.textAlign ?? 'left',
        } as Partial<TextElement>
    }

    if (obj.type === 'rect' || obj.type === 'circle' || obj.type === 'triangle') {
        return {
            ...base,
            fill: typeof obj.fill === 'string' ? obj.fill : RED,
            stroke: obj.stroke ?? 'transparent',
            strokeWidth: obj.strokeWidth ?? 0,
        } as Partial<ShapeElement>
    }

    return base
}

// ─── SelectedElementVM builder ────────────────────────────────────────────────

import type { SelectedElementVM } from '@/store/slideStore'

/** Build a SelectedElementVM (for toolbar / properties panel) from a Fabric object. */
export function fabricObjectToVM(obj: FabricObject): SelectedElementVM {
    const typeMap: Record<string, string> = {
        textbox: 'text', 'i-text': 'text', text: 'text',
        rect: 'shape', circle: 'shape', triangle: 'shape', line: 'shape',
        image: 'image',
    }
    return {
        id: obj.id ?? '',
        type: typeMap[obj.type] ?? obj.type,
        x: Math.round(obj.left ?? 0),
        y: Math.round(obj.top ?? 0),
        width: Math.round(obj.getScaledWidth?.() ?? obj.width ?? 100),
        height: Math.round(obj.getScaledHeight?.() ?? obj.height ?? 100),
        angle: Math.round(obj.angle ?? 0),
        opacity: obj.opacity ?? 1,
        fill: typeof obj.fill === 'string' ? obj.fill : RED,
        stroke: obj.stroke ?? 'transparent',
        strokeWidth: obj.strokeWidth ?? 0,
        fontSize: obj.fontSize ?? 18,
        fontFamily: obj.fontFamily ?? DEFAULT_FONT,
        fontWeight: String(obj.fontWeight ?? 'normal'),
        fontStyle: obj.fontStyle ?? 'normal',
        underline: obj.underline ?? false,
        textAlign: obj.textAlign ?? 'left',
    }
}
