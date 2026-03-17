'use client'

import React, { useState } from 'react'
import { usePresenterStore, selectSlides } from '@/store/slideStore'
import { Plus, Trash2, Copy, MoreVertical, FilePlus } from 'lucide-react'

export default function SlidePanel() {
    const slides = usePresenterStore(selectSlides)
    const {
        activeSlideId,
        setActiveSlide,
        addSlide,
        deleteSlide,
        duplicateSlide,
        reorderSlides,
    } = usePresenterStore()

    const [contextMenu, setContextMenu] = useState<{ id: string; x: number; y: number } | null>(null)

    const handleContextMenu = (e: React.MouseEvent, id: string) => {
        e.preventDefault()
        setContextMenu({ id, x: e.clientX, y: e.clientY })
    }

    const closeMenu = () => setContextMenu(null)

    // Insert a blank slide immediately after the given index
    const insertAfter = (afterId: string) => {
        const { presentation } = usePresenterStore.getState()
        const idx = presentation.slides.findIndex(s => s.id === afterId)
        addSlide()
        const nextSlides = usePresenterStore.getState().presentation.slides
        const newSlideIdx = nextSlides.length - 1
        const target = idx + 1
        if (newSlideIdx !== target) {
            reorderSlides(newSlideIdx, target)
        }
    }

    return (
        <div
            className="flex flex-col border-r border-surface-border bg-surface-panel"
            style={{ width: 180, flexShrink: 0 }}
            onClick={closeMenu}
        >
            {/* Header */}
            <div className="px-3 py-2 border-b border-surface-border flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Slides</span>
                <span className="text-xs text-gray-500">{slides.length}</span>
            </div>

            {/* Slide list */}
            <div className="flex-1 overflow-y-auto py-2 px-2 flex flex-col gap-1.5">
                {slides.map((slide, idx) => {
                    const isActive = slide.id === activeSlideId
                    return (
                        <div
                            key={slide.id}
                            className={`slide-thumb relative rounded cursor-pointer border-2 transition-all group ${isActive
                                    ? 'active border-accent'
                                    : 'border-transparent hover:border-gray-600'
                                }`}
                            onClick={() => setActiveSlide(slide.id)}
                            onContextMenu={(e) => handleContextMenu(e, slide.id)}
                        >
                            {/* Thumbnail image */}
                            <div
                                className="w-full rounded overflow-hidden relative"
                                style={{ aspectRatio: '16/9', background: slide.background }}
                            >
                                {slide.thumbnailDataUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={slide.thumbnailDataUrl}
                                        alt={`Slide ${idx + 1}`}
                                        className="w-full h-full object-cover"
                                        style={{ imageRendering: 'auto' }}
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center">
                                        <span className="text-gray-600 text-xs">Slide {idx + 1}</span>
                                    </div>
                                )}

                                {/* Number badge */}
                                <div className="absolute top-1 left-1 bg-black/60 text-white text-[9px] px-1.5 py-0.5 rounded font-medium">
                                    {idx + 1}
                                </div>

                                {/* ⋮ context-menu trigger button */}
                                <button
                                    onClick={(e) => { e.stopPropagation(); handleContextMenu(e, slide.id) }}
                                    className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 p-0.5 rounded bg-surface/80 text-gray-400 hover:text-white transition-all"
                                >
                                    <MoreVertical size={11} />
                                </button>
                            </div>

                            {/* Slide name */}
                            <div className="px-1 py-0.5">
                                <p className="text-[10px] text-gray-400 truncate">{slide.name}</p>
                            </div>

                            {/* ── Inline controls (only on active slide) ─────── */}
                            {isActive && (
                                <div
                                    className="flex items-center justify-center gap-1 px-1 pb-1"
                                    style={{ borderTop: '1px solid rgba(220,38,38,0.2)', marginTop: 1, paddingTop: 4 }}
                                    onClick={e => e.stopPropagation()}
                                >
                                    {/* Duplicate this slide */}
                                    <button
                                        title="Duplicate slide"
                                        onClick={() => duplicateSlide(slide.id)}
                                        className="flex-1 flex items-center justify-center gap-1 py-1 rounded text-[10px] text-gray-400 hover:text-white hover:bg-surface-hover transition-colors"
                                    >
                                        <Copy size={10} />
                                        <span>Copy</span>
                                    </button>

                                    <div className="w-px h-4 bg-surface-border" />

                                    {/* Add blank slide after this one */}
                                    <button
                                        title="Add slide after"
                                        onClick={() => insertAfter(slide.id)}
                                        className="flex-1 flex items-center justify-center gap-1 py-1 rounded text-[10px] text-gray-400 hover:text-white hover:bg-surface-hover transition-colors"
                                    >
                                        <FilePlus size={10} />
                                        <span>Add</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    )
                })}
            </div>

            {/* Add slide button */}
            <div className="p-2 border-t border-surface-border">
                <button
                    onClick={addSlide}
                    className="w-full flex items-center justify-center gap-2 py-2 rounded text-sm font-semibold text-white transition-all hover:opacity-90 active:scale-95"
                    style={{ background: 'linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)' }}
                >
                    <Plus size={15} />
                    Add Slide
                </button>
            </div>

            {/* Context menu */}
            {contextMenu && (
                <div
                    className="fixed z-50 bg-surface-element border border-surface-border rounded-lg shadow-2xl py-1 w-44"
                    style={{ left: contextMenu.x, top: contextMenu.y }}
                    onClick={(e) => e.stopPropagation()}
                >
                    <button
                        onClick={() => { duplicateSlide(contextMenu.id); closeMenu() }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-gray-300 hover:bg-surface-hover hover:text-white transition-colors"
                    >
                        <Copy size={13} />
                        Duplicate
                    </button>
                    <div className="h-px bg-surface-border my-1" />
                    <button
                        onClick={() => { deleteSlide(contextMenu.id); closeMenu() }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-red-400 hover:bg-red-900/30 hover:text-red-300 transition-colors"
                    >
                        <Trash2 size={13} />
                        Delete
                    </button>
                </div>
            )}
        </div>
    )
}
