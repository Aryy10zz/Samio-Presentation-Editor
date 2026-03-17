'use client'

/**
 * FabricCanvas.tsx
 *
 * Pure renderer: Document Model → Fabric objects → Canvas.
 *
 * This component reads the active slide's `elements` array from the Zustand
 * store and builds Fabric objects from them.  It never stores business data
 * inside Fabric objects — when the user moves/resizes/edits, we translate the
 * Fabric event back into a Document Model patch and dispatch it to the store.
 *
 * Data flow:
 *   Zustand (elements[]) ──► elementToFabricObject() ──► fabric.Canvas
 *   fabric.Canvas (events) ──► fabricObjectToElement() ──► Zustand (updateElement)
 */

import React, {
    useEffect,
    useRef,
    useCallback,
    forwardRef,
    useImperativeHandle,
} from 'react'
import { v4 as uuidv4 } from 'uuid'
import { usePresenterStore } from '@/store/slideStore'
import type { SlideElement, TextElement, ShapeElement, ImageElement } from '@/document/elementModel'
import type { PresentationAsset } from '@/document/presentationSchema'
import { selectionManager } from '@/editor/selection'
import { transformController, layerController } from '@/editor/controllers'
import { renderingPipeline, elementToFabricObject, fabricObjectToPatch, fabricObjectToVM } from '@/editor/rendering'
import { keyboardManager, snapManager } from '@/editor/utils'

// ─── Public handle exposed to parent via ref ──────────────────────────────────

export interface CanvasHandle {
    addText: () => void
    addShape: (type: 'rect' | 'circle' | 'triangle' | 'line' | 'arrow') => void
    addImage: (dataUrl: string) => void
    deleteSelected: () => void
    duplicateSelected: () => void
    bringForward: () => void
    sendBackward: () => void
    exportSlideDataUrl: () => string
    setBackground: (color: string) => void
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    getActiveObject: () => any | null
}

// ─── Constants ────────────────────────────────────────────────────────────────

const SLIDE_W = 760
const SLIDE_H = 427
const RED = '#DC2626'
const DEFAULT_FONT = 'Inter'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type FC = any

// ─── Document Model ↔ Fabric helpers ─────────────────────────────────────────

// ─── Component ────────────────────────────────────────────────────────────────

const FabricCanvasComponent = forwardRef<CanvasHandle>((_, ref) => {
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const fabricRef = useRef<FC>(null)
    // Track which slide we last rendered so we can detect switches
    const renderedSlideIdRef = useRef<string>('')
    // Track the element IDs currently on canvas (to detect add/remove)
    const renderedElementIdsRef = useRef<string[]>([])
    // Debounce thumbnail capture
    const thumbTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    // Prevent feedback loops: persisting → store update → re-render cycle
    const persistingRef = useRef(false)

    const {
        activeSlideId,
        zoom,
        setSelectedElement,
        updateSlideThumbnail,
        updateElement,
        updateSlideElements,
        snapshot,
        addElement,
        addAsset,
        duplicateElement,
        reorderElement,
        deleteElement,
        setActiveTool,
    } = usePresenterStore()

    // ─── Subscribe to presentation changes (elements, background) ────────
    // We use getState() subscriptions to avoid re-rendering the whole
    // component on every keystroke — the canvas updates objects directly.
    const activeSlide = usePresenterStore((s) =>
        s.presentation.slides.find((sl) => sl.id === s.activeSlideId)
    )

    // ─── Thumbnail scheduler ──────────────────────────────────────────────
    const scheduleThumbnail = useCallback(() => {
        if (thumbTimer.current) clearTimeout(thumbTimer.current)
        thumbTimer.current = setTimeout(() => {
            const canvas = fabricRef.current
            const id = usePresenterStore.getState().activeSlideId
            if (canvas && id) {
                updateSlideThumbnail(id, canvas.toDataURL({ format: 'png', multiplier: 0.5 }))
            }
        }, 400)
    }, [updateSlideThumbnail])

    // ─── Persist canvas objects → Document Model ─────────────────────────
    const persistCanvas = useCallback(() => {
        const canvas = fabricRef.current
        const { activeSlideId: id } = usePresenterStore.getState()
        if (!canvas || !id || persistingRef.current) return

        persistingRef.current = true
        try {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const objects: any[] = canvas.getObjects()
            const currentIds = objects.map((o: FC) => o.id).filter(Boolean) as string[]

            // For each fabric object, write back to its matching document element
            objects.forEach((obj: FC) => {
                if (!obj.id) return
                const patch = fabricObjectToPatch(obj)
                updateElement(id, obj.id, patch)
            })

            renderedElementIdsRef.current = currentIds
        } finally {
            persistingRef.current = false
        }

        scheduleThumbnail()
    }, [updateElement, scheduleThumbnail])

    // ─── Sync selected object → store VM (for toolbar / properties) ──────
    const syncSelection = useCallback(() => {
        const canvas = fabricRef.current
        if (!canvas) return
        const obj = canvas.getActiveObject()
        if (!obj) { setSelectedElement(null); return }
        setSelectedElement(fabricObjectToVM(obj))
    }, [setSelectedElement])

    // ─── Full slide render (delegates to RenderingPipeline) ──────────────
    const renderSlide = useCallback(async (
        canvas: FC,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        fabric: any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        slide: any
    ) => {
        renderingPipeline.attachCanvas(canvas, fabric)
        await renderingPipeline.renderSlide(slide)
        renderedElementIdsRef.current = slide.elements?.map((e: SlideElement) => e.id) ?? []
    }, [])

    // ─── Fabric initialisation ────────────────────────────────────────────
    useEffect(() => {
        if (!canvasRef.current) return
        let dead = false
        let fabricCanvas: FC = null

        const init = async () => {
            const mod = await import('fabric')
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const fabric: any = (mod as any).fabric ?? mod
            if (dead) return

            // Clean up ghost containers from React Strict Mode double-mount
            const parent = canvasRef.current?.parentElement
            if (parent) {
                parent.querySelectorAll('.canvas-container').forEach((ghost) => {
                    const raw = ghost.querySelector('#slide-canvas')
                    if (raw) parent.appendChild(raw)
                    ghost.remove()
                })
            }

            // Global object defaults (red selection handles)
            fabric.Object.prototype.set({
                borderColor: RED,
                cornerColor: RED,
                cornerStrokeColor: '#ffffff',
                cornerStyle: 'circle',
                transparentCorners: false,
                cornerSize: 10,
                padding: 6,
                borderScaleFactor: 1.5,
            })

            fabricCanvas = new fabric.Canvas(canvasRef.current, {
                width: SLIDE_W,
                height: SLIDE_H,
                backgroundColor: '#1E1E2E',
                selection: true,
                preserveObjectStacking: true,
                selectionColor: 'rgba(220,38,38,0.08)',
                selectionBorderColor: RED,
                selectionLineWidth: 1.5,
            })

            if (dead) { fabricCanvas.dispose(); return }

            fabricRef.current = fabricCanvas
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            ;(window as any).__fabricCanvas = fabricCanvas

            // ── Attach ALL engine controllers ──────────────────────────
            selectionManager.attachCanvas(fabricCanvas)
            transformController.attachCanvas(fabricCanvas)
            layerController.attachCanvas(fabricCanvas)
            renderingPipeline.attachCanvas(fabricCanvas, fabric)
            snapManager.attachCanvas(fabricCanvas, fabric)
            keyboardManager.mount()

            // ── Events ────────────────────────────────────────────────
            // Delegate selection events to the SelectionManager.
            // It will update the Zustand store and sync visual highlights.
            fabricCanvas.on('selection:created', (e: FC) => {
                const shift = !!(e.e as MouseEvent)?.shiftKey
                selectionManager.onFabricSelectionCreated(e, shift)
            })
            fabricCanvas.on('selection:updated', (e: FC) => {
                const shift = !!(e.e as MouseEvent)?.shiftKey
                selectionManager.onFabricSelectionCreated(e, shift)
            })
            fabricCanvas.on('selection:cleared', () => {
                selectionManager.onFabricSelectionCleared()
            })

            // TransformController handles object:modified (undo snapshot + store update)
            // We also still persist via persistCanvas so thumbnail etc. stay fresh.
            fabricCanvas.on('object:modified', () => {
                // TransformController's listener fires first (attached on same event)
                // then we persist thumbnail
                persistCanvas()
            })

            // After text editing ends, persist the updated text
            fabricCanvas.on('text:editing:exited', persistCanvas)

            // Double-click → text edit mode
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            fabricCanvas.on('mouse:dblclick', (e: any) => {
                const t = e.target
                if (t && (t.type === 'textbox' || t.type === 'i-text')) {
                    fabricCanvas.setActiveObject(t)
                    t.enterEditing()
                    fabricCanvas.renderAll()
                }
            })

            // Textbox resize → wrap width, not stretch font
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            fabricCanvas.on('object:scaling', (e: any) => {
                const t = e.target
                if (!t || t.type !== 'textbox') return
                t.set({ width: t.width * (t.scaleX ?? 1), scaleX: 1, scaleY: 1 })
            })

            // Load the initial slide
            const { presentation, activeSlideId: initialId } = usePresenterStore.getState()
            const initialSlide = presentation.slides.find((s) => s.id === initialId)
            if (initialSlide) {
                await renderSlide(fabricCanvas, fabric, initialSlide)
                renderedSlideIdRef.current = initialId
                scheduleThumbnail()
            }
        }

        init()

        return () => {
            dead = true
            keyboardManager.unmount()
            selectionManager.detachCanvas()
            transformController.detachCanvas()
            layerController.detachCanvas()
            snapManager.detachCanvas()
            renderingPipeline.dispose()
            if (fabricCanvas) { try { fabricCanvas.dispose() } catch { /**/ } fabricCanvas = null }
            if (fabricRef.current) { try { fabricRef.current.dispose() } catch { /**/ } fabricRef.current = null }
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            ;(window as any).__fabricCanvas = null
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // ─── Slide switch ─────────────────────────────────────────────────────
    useEffect(() => {
        const canvas = fabricRef.current
        if (!canvas) return
        if (!activeSlideId || activeSlideId === renderedSlideIdRef.current) return

        const doSwitch = async () => {
            // Persist the outgoing slide before clearing
            const outId = renderedSlideIdRef.current
            if (outId) {
                // Capture thumbnail for the outgoing slide
                const thumb = canvas.toDataURL({ multiplier: 0.2 })
                updateSlideThumbnail(outId, thumb)
            }

            renderedSlideIdRef.current = activeSlideId

            const { presentation } = usePresenterStore.getState()
            const incoming = presentation.slides.find((s) => s.id === activeSlideId)
            if (!incoming) return

            const mod = await import('fabric')
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const fabric: any = (mod as any).fabric ?? mod
            await renderSlide(canvas, fabric, incoming)
            scheduleThumbnail()
        }

        doSwitch()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeSlideId])

    // ─── Respond to element changes from outside (undo/redo, property panel) ─
    // Delegates to RenderingPipeline.syncElements for deterministic partial updates.
    useEffect(() => {
        if (!activeSlide || activeSlide.id !== renderedSlideIdRef.current) return
        if (persistingRef.current) return

        renderingPipeline.syncElements(
            activeSlide.elements,
            activeSlide.background,
            persistingRef
        ).then(() => scheduleThumbnail())

        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeSlide?.elements, activeSlide?.background])

    // ─── Zoom ─────────────────────────────────────────────────────────────
    useEffect(() => {
        const canvas = fabricRef.current
        if (!canvas) return
        canvas.setZoom(zoom)
        canvas.setDimensions({ width: SLIDE_W * zoom, height: SLIDE_H * zoom })
        canvas.renderAll()
    }, [zoom])

    // ─── Tool mode → cursor + selectability ───────────────────────────────
    const activeTool = usePresenterStore((s) => s.activeTool)
    useEffect(() => {
        const canvas = fabricRef.current
        if (!canvas) return
        if (activeTool === 'select') {
            canvas.isDrawingMode = false
            canvas.selection = true
            canvas.defaultCursor = 'default'
            canvas.hoverCursor = 'move'
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            canvas.getObjects().forEach((o: any) => o.set({ selectable: true, evented: true }))
        } else {
            canvas.isDrawingMode = false
            canvas.selection = false
            canvas.defaultCursor = 'crosshair'
            canvas.hoverCursor = 'crosshair'
            canvas.discardActiveObject()
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            canvas.getObjects().forEach((o: any) => o.set({ selectable: false, evented: false }))
        }
        canvas.renderAll()
    }, [activeTool])

    // ─── Click to place new element ───────────────────────────────────────
    useEffect(() => {
        const canvas = fabricRef.current
        if (!canvas) return
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const onDown = async (e: any) => {
            if (activeTool === 'select') return
            const ptr = canvas.getPointer(e.e)
            await spawnElement(ptr.x / zoom, ptr.y / zoom, activeTool)
            setActiveTool('select')
        }
        canvas.on('mouse:down', onDown)
        return () => canvas.off('mouse:down', onDown)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTool, zoom])

    // ─── Spawn element at logical coords → Document Model ────────────────
    const spawnElement = useCallback(async (x: number, y: number, tool: string) => {
        const { activeSlideId: slideId } = usePresenterStore.getState()
        if (!slideId) return

        snapshot()

        const id = uuidv4()
        const cx = x - 60
        const cy = y - 30

        if (tool === 'text') {
            const el: TextElement = {
                id, type: 'text',
                x: x - 100, y: cy, width: 200, height: 60,
                content: 'Click to edit',
                fontFamily: DEFAULT_FONT, fontSize: 24, color: '#F9FAFB',
                fontWeight: 'normal', fontStyle: 'normal', underline: false, textAlign: 'left',
            }
            addElement(slideId, el)
        } else if (tool === 'rect') {
            const el: ShapeElement = {
                id, type: 'shape', shapeType: 'rect',
                x: cx, y: cy, width: 160, height: 100, fill: RED, strokeWidth: 0, borderRadius: 4,
            }
            addElement(slideId, el)
        } else if (tool === 'circle') {
            const el: ShapeElement = {
                id, type: 'shape', shapeType: 'circle',
                x: cx, y: cy, width: 110, height: 110, fill: RED, strokeWidth: 0,
            }
            addElement(slideId, el)
        } else if (tool === 'triangle') {
            const el: ShapeElement = {
                id, type: 'shape', shapeType: 'triangle',
                x: cx, y: cy, width: 120, height: 100, fill: RED, strokeWidth: 0,
            }
            addElement(slideId, el)
        } else if (tool === 'line' || tool === 'arrow') {
            // Lines/arrows represented as thin rects for now
            const el: ShapeElement = {
                id, type: 'shape', shapeType: 'rect',
                x, y, width: 150, height: 3, fill: RED, strokeWidth: 0,
            }
            addElement(slideId, el)
        }
    }, [snapshot, addElement])

    // ─── Keyboard shortcuts ───────────────────────────────────────────────
    // The KeyboardManager singleton (mounted in init) handles most shortcuts.
    // We only handle the Escape key here to reset the tool mode immediately.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const t = e.target as HTMLElement
            if (t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA' || t?.isContentEditable) return
            if (e.key === 'Escape') setActiveTool('select')
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [setActiveTool])

    // ─── Imperative API for Toolbar buttons ───────────────────────────────
    useImperativeHandle(ref, () => ({
        addText: () => spawnElement(SLIDE_W / 2, SLIDE_H / 2, 'text'),
        addShape: (type) => spawnElement(SLIDE_W / 2, SLIDE_H / 2, type),

        addImage: async (dataUrl: string) => {
            const { activeSlideId: slideId } = usePresenterStore.getState()
            if (!slideId) return

            // Store the image as a presentation asset
            const assetId = uuidv4()
            const asset: PresentationAsset = { id: assetId, type: 'image', url: dataUrl }
            addAsset(asset)

            // Determine natural dimensions via an Image element
            const img = new Image()
            img.onload = () => {
                const scale = Math.min(SLIDE_W * 0.7 / img.width, SLIDE_H * 0.7 / img.height, 1)
                const w = img.width * scale
                const h = img.height * scale
                const el: ImageElement = {
                    id: uuidv4(),
                    type: 'image',
                    assetId,
                    x: (SLIDE_W - w) / 2,
                    y: (SLIDE_H - h) / 2,
                    width: w,
                    height: h,
                }
                snapshot()
                addElement(slideId, el)
            }
            img.src = dataUrl
        },

        deleteSelected: () => {
            const canvas = fabricRef.current; if (!canvas) return
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const active = canvas.getActiveObjects() as any[]; if (!active.length) return
            const { activeSlideId: slideId } = usePresenterStore.getState()
            snapshot()
            active.forEach((o) => {
                if (o.id && slideId) deleteElement(slideId, o.id)
                canvas.remove(o)
            })
            canvas.discardActiveObject(); canvas.renderAll()
        },

        duplicateSelected: () => {
            const canvas = fabricRef.current; if (!canvas) return
            const active = canvas.getActiveObject(); if (!active?.id) return
            const { activeSlideId: slideId } = usePresenterStore.getState()
            if (!slideId) return
            snapshot()
            duplicateElement(slideId, active.id)
        },

        bringForward: () => {
            const { activeSlideId: slideId } = usePresenterStore.getState()
            const canvas = fabricRef.current; if (!canvas) return
            const o = canvas.getActiveObject(); if (!o?.id || !slideId) return
            // LayerController updates the Document Model and syncs Fabric order
            layerController.bringForward(slideId, o.id)
        },

        sendBackward: () => {
            const { activeSlideId: slideId } = usePresenterStore.getState()
            const canvas = fabricRef.current; if (!canvas) return
            const o = canvas.getActiveObject(); if (!o?.id || !slideId) return
            layerController.sendBackward(slideId, o.id)
        },

        exportSlideDataUrl: () => fabricRef.current?.toDataURL({ multiplier: 2 }) ?? '',

        setBackground: (color: string) => {
            const { activeSlideId: slideId } = usePresenterStore.getState()
            if (!slideId) return
            usePresenterStore.getState().updateSlideBackground(slideId, color)
        },

        getActiveObject: () => fabricRef.current?.getActiveObject() ?? null,
    }))

    return <canvas ref={canvasRef} id="slide-canvas" style={{ display: 'block' }} />
})

FabricCanvasComponent.displayName = 'FabricCanvas'
export default FabricCanvasComponent
