'use client'

import React, { useEffect, useState, useCallback, useRef } from 'react'
import { usePresenterStore } from '@/store/slideStore'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'

const SLIDE_W = 760
const SLIDE_H = 427

export default function PresentationMode() {
    const { presentation, activeSlideId, setPresentMode } = usePresenterStore()
    const slides = presentation.slides
    const presentationTitle = presentation.title

    // Start from the currently active slide
    const initialIdx = Math.max(0, slides.findIndex(s => s.id === activeSlideId))
    const [current, setCurrent] = useState(initialIdx)
    const [showControls, setShowControls] = useState(true)
    const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

    const total = slides.length

    const goNext = useCallback(() => setCurrent(c => Math.min(c + 1, total - 1)), [total])
    const goPrev = useCallback(() => setCurrent(c => Math.max(c - 1, 0)), [])

    const exit = useCallback(async () => {
        if (document.fullscreenElement) {
            try { await document.exitFullscreen() } catch { /* ignore */ }
        }
        setPresentMode(false)
    }, [setPresentMode])

    // ── Enter native fullscreen on mount ──────────────────────────
    useEffect(() => {
        const enterFullscreen = async () => {
            try {
                await document.documentElement.requestFullscreen()
            } catch {
                // Fullscreen not available — silently continue
            }
        }
        enterFullscreen()

        // Exit fullscreen when present mode is unmounted
        return () => {
            if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => {})
            }
        }
    }, [])

    // ── Keyboard navigation ───────────────────────────────────────
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'ArrowRight' || e.key === 'Space') { e.preventDefault(); goNext() }
            else if (e.key === 'ArrowLeft') { e.preventDefault(); goPrev() }
            else if (e.key === 'Escape') exit()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [goNext, goPrev, exit])

    // ── Auto-hide controls after 3 s of mouse inactivity ─────────
    const resetHideTimer = useCallback(() => {
        setShowControls(true)
        if (hideTimer.current) clearTimeout(hideTimer.current)
        hideTimer.current = setTimeout(() => setShowControls(false), 3000)
    }, [])

    useEffect(() => {
        resetHideTimer()
        return () => { if (hideTimer.current) clearTimeout(hideTimer.current) }
    }, [resetHideTimer])

    const slide = slides[current]

    // ── Generate a high-res snapshot for this slide ───────────────
    // Renders Document Model elements onto an off-screen Fabric StaticCanvas at
    // 3× scale to produce a crisp full-screen image.
    const [hdUrl, setHdUrl] = useState<string | null>(null)
    const renderInProgress = useRef(false)

    useEffect(() => {
        if (!slide) return
        let cancelled = false
        renderInProgress.current = true
        setHdUrl(null)

        const render = async () => {
            try {
                const mod = await import('fabric')
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const fabric: any = (mod as any).fabric ?? mod

                const MULT = 3
                const W = SLIDE_W * MULT
                const H = SLIDE_H * MULT

                const el = document.createElement('canvas')
                el.width = W
                el.height = H

                const staticCanvas = new fabric.StaticCanvas(el, {
                    width: W, height: H,
                    backgroundColor: slide.background ?? '#1E1E2E',
                })
                staticCanvas.setZoom(MULT)

                // ── Render from Document Model elements ──────────────────
                if (slide.elements?.length > 0) {
                    for (const element of slide.elements) {
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        const assets = usePresenterStore.getState().presentation.assets
                        const base = {
                            left: element.x, top: element.y,
                            width: element.width, height: element.height,
                            angle: element.rotation ?? 0,
                            opacity: element.opacity ?? 1,
                            selectable: false, evented: false,
                        }
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        let obj: any = null
                        if (element.type === 'text') {
                            obj = new fabric.Textbox(element.content || '', {
                                ...base,
                                fontSize: element.fontSize,
                                fontFamily: element.fontFamily,
                                fill: element.color,
                                fontWeight: element.fontWeight ?? 'normal',
                                fontStyle: element.fontStyle ?? 'normal',
                                underline: element.underline ?? false,
                                textAlign: element.textAlign ?? 'left',
                            })
                        } else if (element.type === 'shape') {
                            const shapeBase = { ...base, fill: element.fill, stroke: element.stroke ?? 'transparent', strokeWidth: element.strokeWidth ?? 0 }
                            if (element.shapeType === 'rect') obj = new fabric.Rect({ ...shapeBase, rx: element.borderRadius ?? 4, ry: element.borderRadius ?? 4 })
                            else if (element.shapeType === 'circle') obj = new fabric.Circle({ ...shapeBase, radius: element.width / 2 })
                            else if (element.shapeType === 'triangle') obj = new fabric.Triangle(shapeBase)
                        } else if (element.type === 'image') {
                            const asset = assets.find(a => a.id === element.assetId)
                            if (asset?.url) {
                                obj = await new Promise(resolve => fabric.Image.fromURL(asset.url, (img: unknown) => { (img as { set: (p: object) => void }).set(base); resolve(img) }))
                            }
                        }
                        if (obj) staticCanvas.add(obj)
                    }
                }
                // Also support legacy template slides
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                else if ((slide as any)._legacyTemplateJson?.length > 0) {
                    await new Promise<void>(resolve => {
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        fabric.util.enlivenObjects((slide as any)._legacyTemplateJson, (objs: any[]) => {
                            objs.forEach(o => staticCanvas.add(o)); resolve()
                        }, 'fabric')
                    })
                }

                staticCanvas.renderAll()

                if (!cancelled) {
                    const url = staticCanvas.toDataURL({ format: 'png', multiplier: 1 })
                    setHdUrl(url)
                }

                staticCanvas.dispose()
            } catch {
                // Fallback to thumbnail if render fails
                if (!cancelled && slide.thumbnailDataUrl) {
                    setHdUrl(slide.thumbnailDataUrl)
                }
            }
        }

        render()
        return () => { cancelled = true }
    }, [current, slide?.id]) // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <div
            className="fixed inset-0 z-[9999] flex flex-col select-none"
            style={{ background: '#000' }}
            onMouseMove={resetHideTimer}
            onClick={resetHideTimer}
        >
            {/* ── Main slide area ─────────────────────────────────── */}
            <div className="flex-1 flex items-center justify-center relative overflow-hidden">

                {/* Slide image */}
                {hdUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={hdUrl}
                        alt={`Slide ${current + 1}`}
                        draggable={false}
                        style={{
                            maxWidth: '100vw',
                            maxHeight: 'calc(100vh - 52px)',
                            width: 'auto',
                            height: 'auto',
                            objectFit: 'contain',
                            display: 'block',
                        }}
                    />
                ) : (
                    // Loading skeleton while HD renders
                    <div
                        style={{
                            width: '80vw',
                            maxWidth: 1280,
                            aspectRatio: '16/9',
                            background: slide?.background ?? '#1E1E2E',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: 4,
                        }}
                    >
                        <div style={{
                            width: 48, height: 48, borderRadius: '50%',
                            border: '3px solid rgba(220,38,38,0.3)',
                            borderTopColor: '#DC2626',
                            animation: 'spin 0.8s linear infinite',
                        }} />
                        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                    </div>
                )}

                {/* ── Prev button ─────────────────────────────────── */}
                <button
                    onClick={(e) => { e.stopPropagation(); goPrev() }}
                    disabled={current === 0}
                    style={{
                        position: 'absolute', left: 20, top: '50%', transform: 'translateY(-50%)',
                        background: 'rgba(220,38,38,0.15)',
                        border: '1px solid rgba(220,38,38,0.3)',
                        backdropFilter: 'blur(8px)',
                        borderRadius: '50%', width: 52, height: 52,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        cursor: 'pointer', transition: 'all 0.2s',
                        opacity: showControls && current > 0 ? 1 : 0,
                        pointerEvents: showControls && current > 0 ? 'auto' : 'none',
                    }}
                    onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(220,38,38,0.6)' }}
                    onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(220,38,38,0.15)' }}
                    aria-label="Previous slide"
                >
                    <ChevronLeft size={26} color="#fff" />
                </button>

                {/* ── Next button ──────────────────────────────────── */}
                <button
                    onClick={(e) => { e.stopPropagation(); goNext() }}
                    disabled={current === total - 1}
                    style={{
                        position: 'absolute', right: 20, top: '50%', transform: 'translateY(-50%)',
                        background: 'rgba(220,38,38,0.15)',
                        border: '1px solid rgba(220,38,38,0.3)',
                        backdropFilter: 'blur(8px)',
                        borderRadius: '50%', width: 52, height: 52,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        cursor: 'pointer', transition: 'all 0.2s',
                        opacity: showControls && current < total - 1 ? 1 : 0,
                        pointerEvents: showControls && current < total - 1 ? 'auto' : 'none',
                    }}
                    onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(220,38,38,0.6)' }}
                    onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'rgba(220,38,38,0.15)' }}
                    aria-label="Next slide"
                >
                    <ChevronRight size={26} color="#fff" />
                </button>
            </div>

            {/* ── Bottom HUD ──────────────────────────────────────── */}
            <div
                style={{
                    height: 52, flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '0 24px',
                    background: 'rgba(0,0,0,0.7)',
                    backdropFilter: 'blur(12px)',
                    borderTop: '1px solid rgba(255,255,255,0.06)',
                    transition: 'opacity 0.3s',
                    opacity: showControls ? 1 : 0,
                }}
            >
                {/* Title */}
                <span style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {presentationTitle}
                </span>

                {/* Dot progress */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                        {slides.map((_, i) => (
                            <button
                                key={i}
                                onClick={() => setCurrent(i)}
                                style={{
                                    width: i === current ? 22 : 8, height: 8,
                                    borderRadius: 4,
                                    background: i === current ? '#DC2626' : 'rgba(255,255,255,0.25)',
                                    border: 'none', cursor: 'pointer',
                                    transition: 'all 0.25s',
                                    padding: 0,
                                }}
                                aria-label={`Go to slide ${i + 1}`}
                            />
                        ))}
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,0.5)', tabularNums: true } as React.CSSProperties}>
                        {current + 1} / {total}
                    </span>
                </div>

                {/* Exit */}
                <button
                    onClick={exit}
                    style={{
                        display: 'flex', alignItems: 'center', gap: 6,
                        padding: '5px 12px', borderRadius: 6, border: '1px solid rgba(255,255,255,0.15)',
                        background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.6)',
                        fontSize: 12, cursor: 'pointer', transition: 'all 0.2s',
                    }}
                    onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.color = '#fff'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(220,38,38,0.5)' }}
                    onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.color = 'rgba(255,255,255,0.6)'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(255,255,255,0.15)' }}
                    aria-label="Exit presentation"
                >
                    <X size={13} />
                    <span>Exit (Esc)</span>
                </button>
            </div>
        </div>
    )
}
