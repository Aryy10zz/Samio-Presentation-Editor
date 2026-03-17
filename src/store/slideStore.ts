/**
 * slideStore.ts
 *
 * Zustand store for the presentation editor.
 * The store's single source of truth is a `Presentation` object from the
 * Document Model layer (src/document/).  Fabric.js reads FROM this store and
 * writes back TO it — it never holds canonical data itself.
 *
 * Architecture:
 *   UI Components → Zustand Store (Document Model) → Fabric Renderer → Canvas
 */

import { create } from 'zustand'
import { v4 as uuidv4 } from 'uuid'
import type { Presentation, PresentationAsset } from '@/document/presentationSchema'
import type { Slide } from '@/document/slideModel'
import type { SlideElement } from '@/document/elementModel'
import {
    addElementCmd,
    updateElementCmd,
    deleteElementCmd,
    duplicateElementCmd,
    reorderElementCmd,
} from '@/editor/commands'
import { TEMPLATES } from '@/lib/templates'

// ─── Re-export document types for backwards-compatible imports ───────────────
// Components that imported these from slideStore can continue to do so.
export type { SlideElement }
export type ElementType = SlideElement['type']

// ─── Tool mode (UI-only concept, not part of the document model) ─────────────

export type ToolMode =
    | 'select'
    | 'text'
    | 'rect'
    | 'circle'
    | 'triangle'
    | 'line'
    | 'arrow'
    | 'image'

// ─── Selected element view model ─────────────────────────────────────────────
// A flattened, mutable snapshot of the active element used by the properties
// panel and toolbar. Reading from the document model directly would require
// discriminated-union narrowing everywhere in the UI — this flat mirror is
// easier to bind against form controls.

export interface SelectedElementVM {
    id: string
    type: string
    x: number
    y: number
    width: number
    height: number
    angle: number
    opacity: number
    fill: string
    stroke: string
    strokeWidth: number
    fontSize: number
    fontFamily: string
    fontWeight: string
    fontStyle: string
    underline: boolean
    textAlign: string
}

// ─── Store interface ──────────────────────────────────────────────────────────

interface PresenterStore {
    // ── Document Model ────────────────────────────────────────────
    presentation: Presentation

    // ── Active state ──────────────────────────────────────────────
    activeSlideId: string
    activeElementId: string | null

    // ── Undo / Redo (snapshot of the full Presentation) ──────────
    history: Presentation[]
    future: Presentation[]

    // ── UI-only state ─────────────────────────────────────────────
    activeTool: ToolMode
    setActiveTool: (tool: ToolMode) => void

    /** Flat view-model of the currently selected element (for toolbar/properties). */
    selectedElement: SelectedElementVM | null
    setSelectedElement: (el: SelectedElementVM | null) => void

    templateModalOpen: boolean
    setTemplateModalOpen: (open: boolean) => void

    zoom: number
    setZoom: (zoom: number) => void

    isPresentMode: boolean
    setPresentMode: (v: boolean) => void

    // ── Computed helpers ──────────────────────────────────────────
    /** Convenience getter returning the currently active Slide object. */
    activeSlide: () => Slide | undefined

    // ── Presentation-level actions ────────────────────────────────
    setPresentationTitle: (title: string) => void

    // ── Slide actions ─────────────────────────────────────────────
    addSlide: () => void
    deleteSlide: (id: string) => void
    duplicateSlide: (id: string) => void
    setActiveSlide: (id: string) => void
    reorderSlides: (from: number, to: number) => void
    updateSlideBackground: (id: string, color: string) => void
    updateSlideThumbnail: (id: string, dataUrl: string) => void

    // ── Element actions (delegate to command modules) ─────────────
    addElement: (slideId: string, element: SlideElement) => void
    updateElement: (slideId: string, elementId: string, patch: Partial<SlideElement>) => void
    deleteElement: (slideId: string, elementId: string) => void
    duplicateElement: (slideId: string, elementId: string) => void
    reorderElement: (slideId: string, elementId: string, direction: 'forward' | 'backward') => void

    /** Update all elements of the active slide at once (called by the Fabric renderer). */
    updateSlideElements: (slideId: string, elements: SlideElement[]) => void

    // ── Selected element helpers ──────────────────────────────────
    setActiveElement: (id: string | null) => void

    // ── Asset management ──────────────────────────────────────────
    addAsset: (asset: PresentationAsset) => string

    // ── Undo / Redo ───────────────────────────────────────────────
    snapshot: () => void
    undo: () => void
    redo: () => void

    // ── Template loading ──────────────────────────────────────────
    loadTemplate: (templateId: string) => void
}

// ─── Factory helpers ──────────────────────────────────────────────────────────

function createDefaultSlide(name = 'Slide 1'): Slide {
    return {
        id: uuidv4(),
        name,
        background: '#1E1E2E',
        elements: [],
    }
}

function createDefaultPresentation(): Presentation {
    const firstSlide = createDefaultSlide('Slide 1')
    return {
        id: uuidv4(),
        title: 'Untitled Presentation',
        slides: [firstSlide],
        assets: [],
        schemaVersion: '1.0.0',
    }
}

/** Deep-clone the presentation via JSON serialization (safe for plain data). */
function clonePresentation(p: Presentation): Presentation {
    return JSON.parse(JSON.stringify(p))
}

/** Apply a patch to the store's presentation immutably and push to undo history. */
function applyPresentationPatch(
    get: () => PresenterStore,
    set: (partial: Partial<PresenterStore>) => void,
    updater: (draft: Presentation) => Presentation,
    pushHistory = true
) {
    const { presentation, history } = get()
    const next = updater(clonePresentation(presentation))
    set({
        presentation: next,
        ...(pushHistory
            ? { history: [...history, clonePresentation(presentation)], future: [] }
            : {}),
    })
}

// ─── Store ────────────────────────────────────────────────────────────────────

const initialPresentation = createDefaultPresentation()

export const usePresenterStore = create<PresenterStore>((set, get) => ({
    presentation: initialPresentation,
    activeSlideId: initialPresentation.slides[0].id,
    activeElementId: null,
    history: [],
    future: [],

    // ── UI-only ───────────────────────────────────────────────────
    activeTool: 'select',
    setActiveTool: (tool) => set({ activeTool: tool }),

    selectedElement: null,
    setSelectedElement: (el) => set({ selectedElement: el }),

    templateModalOpen: false,
    setTemplateModalOpen: (open) => set({ templateModalOpen: open }),

    zoom: 1,
    setZoom: (zoom) => set({ zoom: Math.max(0.25, Math.min(3, zoom)) }),

    isPresentMode: false,
    setPresentMode: (v) => set({ isPresentMode: v }),

    // ── Computed ──────────────────────────────────────────────────
    activeSlide: () => {
        const { presentation, activeSlideId } = get()
        return presentation.slides.find((s) => s.id === activeSlideId)
    },

    // ── Presentation-level ────────────────────────────────────────
    setPresentationTitle: (title) => {
        applyPresentationPatch(get, set, (p) => ({ ...p, title }), false)
    },

    // ── Slide actions ─────────────────────────────────────────────
    addSlide: () => {
        const { presentation } = get()
        const newSlide = createDefaultSlide(`Slide ${presentation.slides.length + 1}`)
        applyPresentationPatch(get, set, (p) => ({
            ...p,
            slides: [...p.slides, newSlide],
        }))
        set({ activeSlideId: newSlide.id })
    },

    deleteSlide: (id) => {
        const { presentation } = get()
        if (presentation.slides.length === 1) return
        const idx = presentation.slides.findIndex((s) => s.id === id)
        const filtered = presentation.slides.filter((s) => s.id !== id)
        const newActive =
            get().activeSlideId === id
                ? filtered[Math.max(0, idx - 1)].id
                : get().activeSlideId
        applyPresentationPatch(get, set, (p) => ({ ...p, slides: filtered }))
        set({ activeSlideId: newActive })
    },

    duplicateSlide: (id) => {
        const { presentation } = get()
        const idx = presentation.slides.findIndex((s) => s.id === id)
        const original = presentation.slides[idx]
        const copy: Slide = {
            ...clonePresentation(original as unknown as Presentation) as unknown as Slide,
            id: uuidv4(),
            name: (original.name ?? 'Slide') + ' (Copy)',
            elements: original.elements.map((el) => ({ ...el, id: uuidv4() })),
            thumbnailDataUrl: original.thumbnailDataUrl,
        }
        applyPresentationPatch(get, set, (p) => {
            const next = [...p.slides]
            next.splice(idx + 1, 0, copy)
            return { ...p, slides: next }
        })
        set({ activeSlideId: copy.id })
    },

    setActiveSlide: (id) => set({ activeSlideId: id }),

    reorderSlides: (from, to) => {
        applyPresentationPatch(get, set, (p) => {
            const next = [...p.slides]
            const [removed] = next.splice(from, 1)
            next.splice(to, 0, removed)
            return { ...p, slides: next }
        }, false)
    },

    updateSlideBackground: (id, color) => {
        applyPresentationPatch(get, set, (p) => ({
            ...p,
            slides: p.slides.map((s) => (s.id === id ? { ...s, background: color } : s)),
        }))
    },

    updateSlideThumbnail: (id, dataUrl) => {
        // Don't push history for thumbnail updates — they're renderer artefacts
        applyPresentationPatch(get, set, (p) => ({
            ...p,
            slides: p.slides.map((s) =>
                s.id === id ? { ...s, thumbnailDataUrl: dataUrl } : s
            ),
        }), false)
    },

    // ── Element actions ───────────────────────────────────────────
    addElement: (slideId, element) => {
        applyPresentationPatch(get, set, (p) => addElementCmd(p, slideId, element))
    },

    updateElement: (slideId, elementId, patch) => {
        // Updating an element shouldn't push snapshot every keystroke when text editing;
        // callers that want undo should call snapshot() first.
        applyPresentationPatch(get, set, (p) =>
            updateElementCmd(p, slideId, elementId, patch), false)
    },

    deleteElement: (slideId, elementId) => {
        applyPresentationPatch(get, set, (p) => deleteElementCmd(p, slideId, elementId))
    },

    duplicateElement: (slideId, elementId) => {
        applyPresentationPatch(get, set, (p) => duplicateElementCmd(p, slideId, elementId))
    },

    reorderElement: (slideId, elementId, direction) => {
        applyPresentationPatch(get, set, (p) =>
            reorderElementCmd(p, slideId, elementId, direction))
    },

    updateSlideElements: (slideId, elements) => {
        applyPresentationPatch(get, set, (p) => ({
            ...p,
            slides: p.slides.map((s) => (s.id === slideId ? { ...s, elements } : s)),
        }), false)
    },

    // ── Selection ─────────────────────────────────────────────────
    setActiveElement: (id) => set({ activeElementId: id }),

    // ── Assets ───────────────────────────────────────────────────
    addAsset: (asset) => {
        applyPresentationPatch(get, set, (p) => ({
            ...p,
            assets: [...p.assets, asset],
        }), false)
        return asset.id
    },

    // ── Undo / Redo ───────────────────────────────────────────────
    snapshot: () => {
        const { presentation, history } = get()
        set({ history: [...history, clonePresentation(presentation)], future: [] })
    },

    undo: () => {
        const { history, presentation, future } = get()
        if (!history.length) return
        const previous = history[history.length - 1]
        set({
            presentation: previous,
            activeSlideId: previous.slides[0]?.id ?? '',
            history: history.slice(0, -1),
            future: [clonePresentation(presentation), ...future],
        })
    },

    redo: () => {
        const { history, presentation, future } = get()
        if (!future.length) return
        const next = future[0]
        set({
            presentation: next,
            activeSlideId: next.slides[0]?.id ?? '',
            history: [...history, clonePresentation(presentation)],
            future: future.slice(1),
        })
    },

    // ── Template loading ──────────────────────────────────────────
    loadTemplate: (templateId) => {
        const template = TEMPLATES.find((t) => t.id === templateId)
        if (!template) return

        // Convert legacy template format into Document Model slides.
        // Template objects are stored as raw Fabric JSON, so we temporarily
        // store them as opaque canvasData on the slide and let the renderer
        // deserialize them. This is a one-shot migration path.
        const slides: Slide[] = template.slides.map((ts, i) => ({
            id: uuidv4(),
            name: `Slide ${i + 1}`,
            background: ts.background,
            elements: [],
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            _legacyTemplateJson: ts.objects as any,
        }))

        applyPresentationPatch(get, set, (p) => ({
            ...p,
            slides,
            assets: [],
        }))
        set({ activeSlideId: slides[0].id, templateModalOpen: false })
    },
}))

// ─── Backwards-compatibility shims ───────────────────────────────────────────
// These selectors existed on the old store shape. Components that haven't been
// fully updated yet can still compile by destructuring these names.

/**
 * Returns the flat slides array from the presentation for components that
 * haven't yet migrated to reading from `presentation.slides`.
 */
export function selectSlides(state: PresenterStore) {
    return state.presentation.slides
}

export function selectPresentationTitle(state: PresenterStore) {
    return state.presentation.title
}
