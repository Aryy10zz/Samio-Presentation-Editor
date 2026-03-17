'use client'

import React, { useState } from 'react'
import { usePresenterStore } from '@/store/slideStore'
import { canvasHandleRef } from '@/components/canvas/CanvasArea'
import {
    Undo2,
    Redo2,
    Download,
    Play,
    Layout,
    ChevronDown,
    Loader2,
    FileText,
    Presentation,
} from 'lucide-react'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    DropdownMenuSeparator,
} from '@radix-ui/react-dropdown-menu'

export default function TopBar() {
    const {
        presentation,
        setPresentationTitle,
        undo,
        redo,
        history,
        future,
        setTemplateModalOpen,
        setPresentMode,
    } = usePresenterStore()

    const { title: presentationTitle, slides } = presentation

    const [editing, setEditing] = useState(false)
    const [titleInput, setTitleInput] = useState(presentationTitle)
    const [exporting, setExporting] = useState(false)

    const handleTitleBlur = () => {
        setPresentationTitle(titleInput || 'Untitled Presentation')
        setEditing(false)
    }

    // ── Export to PDF ─────────────────────────────────────────────
    const handleExportPdf = async () => {
        if (exporting) return
        setExporting(true)
        try {
            const { jsPDF } = await import('jspdf')

            // 16:9 landscape — 280 × 157.5 mm
            const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [280, 157.5] })

            for (let i = 0; i < slides.length; i++) {
                if (i > 0) pdf.addPage()

                const slide = slides[i]
                let dataUrl: string | undefined

                // Use full-res canvas export for the active slide
                if (i === 0 || !slide.thumbnailDataUrl) {
                    dataUrl = canvasHandleRef.current?.exportSlideDataUrl() ?? slide.thumbnailDataUrl
                } else {
                    // Upscale thumbnail via off-screen canvas for other slides
                    dataUrl = await upscaleDataUrl(slide.thumbnailDataUrl, 1920, 1080)
                }

                if (dataUrl) {
                    pdf.addImage(dataUrl, 'PNG', 0, 0, 280, 157.5)
                } else {
                    // Blank colored page
                    pdf.setFillColor(30, 30, 46)
                    pdf.rect(0, 0, 280, 157.5, 'F')
                }
            }

            pdf.save(`${presentationTitle || 'Presentation'}.pdf`)
        } catch (err) {
            console.error('PDF export failed:', err)
        } finally {
            setExporting(false)
        }
    }


    // ── Export to PPTX (via server API route) ────────────────────────────
    const handleExportPptx = async () => {
        if (exporting) return
        setExporting(true)
        try {
            const res = await fetch('/api/export/pptx', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ presentation }),
            })

            if (!res.ok) {
                const { error } = await res.json().catch(() => ({ error: 'Unknown error' }))
                throw new Error(error ?? `Server responded with ${res.status}`)
            }

            // Trigger browser download from the returned binary
            const blob = await res.blob()
            const url  = URL.createObjectURL(blob)
            const a    = document.createElement('a')
            a.href     = url
            a.download = `${presentationTitle || 'Presentation'}.pptx`
            document.body.appendChild(a)
            a.click()
            document.body.removeChild(a)
            URL.revokeObjectURL(url)
        } catch (err) {
            console.error('PPTX export failed:', err)
        } finally {
            setExporting(false)
        }
    }


    return (
        <div
            className="flex items-center justify-between px-4 h-12 border-b border-surface-border bg-surface-panel"
            style={{ flexShrink: 0 }}
        >
            {/* Left: Logo + Title */}
            <div className="flex items-center gap-3">
                {/* Logo */}
                <div className="flex items-center gap-1.5">
                    <div
                        className="w-7 h-7 rounded-md flex items-center justify-center text-white font-bold text-sm"
                        style={{ background: 'linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)' }}
                    >
                        P
                    </div>
                    <span className="text-xs font-semibold text-gray-400 tracking-wide hidden sm:block">
                        MyPowerPoint
                    </span>
                </div>

                <div className="w-px h-6 bg-surface-border mx-1" />

                {/* Editable title */}
                {editing ? (
                    <input
                        autoFocus
                        value={titleInput}
                        onChange={(e) => setTitleInput(e.target.value)}
                        onBlur={handleTitleBlur}
                        onKeyDown={(e) => e.key === 'Enter' && handleTitleBlur()}
                        className="text-sm font-medium bg-surface-element border border-accent rounded px-2 py-0.5 text-white outline-none"
                        style={{ minWidth: 180 }}
                    />
                ) : (
                    <button
                        onClick={() => { setEditing(true); setTitleInput(presentationTitle) }}
                        className="text-sm font-medium text-gray-200 hover:text-white transition-colors max-w-xs truncate"
                    >
                        {presentationTitle}
                    </button>
                )}
            </div>

            {/* Center: Undo / Redo */}
            <div className="flex items-center gap-1">
                <button
                    onClick={undo}
                    disabled={!history.length}
                    className="p-1.5 rounded hover:bg-surface-hover text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors tooltip"
                    data-tooltip="Undo (Ctrl+Z)"
                >
                    <Undo2 size={16} />
                </button>
                <button
                    onClick={redo}
                    disabled={!future.length}
                    className="p-1.5 rounded hover:bg-surface-hover text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors tooltip"
                    data-tooltip="Redo (Ctrl+Y)"
                >
                    <Redo2 size={16} />
                </button>
            </div>

            {/* Right: Templates + Export + Present */}
            <div className="flex items-center gap-2">
                <button
                    onClick={() => setTemplateModalOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded text-sm text-gray-300 hover:bg-surface-hover border border-surface-border transition-colors"
                >
                    <Layout size={13} />
                    <span>Templates</span>
                    <ChevronDown size={12} className="text-gray-500" />
                </button>

                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            disabled={exporting}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded text-sm text-gray-300 hover:bg-surface-hover border border-surface-border transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            {exporting ? (
                                <Loader2 size={13} className="animate-spin" />
                            ) : (
                                <Download size={13} />
                            )}
                            <span className="hidden sm:inline">{exporting ? 'Exporting…' : 'Export'}</span>
                            <ChevronDown size={11} className="text-gray-500 ml-0.5" />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                        sideOffset={6}
                        align="end"
                        className="z-50 min-w-[170px] bg-surface-panel border border-surface-border rounded-lg shadow-xl py-1 text-sm text-gray-200"
                    >
                        <DropdownMenuItem
                            onSelect={handleExportPdf}
                            className="flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-surface-hover rounded-md mx-1 outline-none"
                        >
                            <FileText size={14} className="text-gray-400" />
                            Export as PDF
                        </DropdownMenuItem>
                        <DropdownMenuSeparator className="my-1 border-t border-surface-border" />
                        <DropdownMenuItem
                            onSelect={handleExportPptx}
                            className="flex items-center gap-2.5 px-3 py-2 cursor-pointer hover:bg-surface-hover rounded-md mx-1 outline-none"
                        >
                            <Presentation size={14} className="text-gray-400" />
                            Export as PPTX
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>

                <button
                    onClick={() => setPresentMode(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded text-sm font-semibold text-white transition-all hover:opacity-90 active:scale-95"
                    style={{ background: 'linear-gradient(135deg, #DC2626 0%, #B91C1C 100%)' }}
                    title="Present"
                >
                    <Play size={13} />
                    <span>Present</span>
                </button>
            </div>
        </div>
    )
}

// ── Upscale a thumbnail dataURL via an off-screen canvas ──────────
function upscaleDataUrl(dataUrl: string, w: number, h: number): Promise<string> {
    return new Promise((resolve) => {
        const img = new Image()
        img.onload = () => {
            const canvas = document.createElement('canvas')
            canvas.width = w
            canvas.height = h
            const ctx = canvas.getContext('2d')
            if (ctx) {
                ctx.drawImage(img, 0, 0, w, h)
                resolve(canvas.toDataURL('image/png'))
            } else {
                resolve(dataUrl)
            }
        }
        img.onerror = () => resolve(dataUrl)
        img.src = dataUrl
    })
}
