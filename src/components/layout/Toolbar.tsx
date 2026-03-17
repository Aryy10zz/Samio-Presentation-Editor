'use client'

import React, { useCallback, useRef } from 'react'
import { usePresenterStore, type ToolMode } from '@/store/slideStore'
import { canvasHandleRef } from '@/components/canvas/CanvasArea'
import {
    MousePointer2,
    Type,
    Square,
    Circle,
    Triangle,
    Minus,
    ArrowRight,
    Image as ImageIcon,
    Trash2,
    Copy,
    ArrowUp,
    ArrowDown,
    Bold,
    Italic,
    Underline,
    AlignLeft,
    AlignCenter,
    AlignRight,
    AlignJustify,
    ChevronUp,
    ChevronDown,
} from 'lucide-react'

// Full 20-font list (web-safe + Google Fonts loaded in layout.tsx)
const FONT_LIST = [
    'Helvetica',
    'Calibri',
    'Arial',
    'Verdana',
    'Tahoma',
    'Roboto',
    'Open Sans',
    'Lato',
    'Montserrat',
    'Nunito',
    'Poppins',
    'Garamond',
    'Georgia',
    'Libre Baskerville',
    'Palatino',
    'Playfair Display',
    'Bebas Neue',
    'Futura',
    'Raleway',
    'Rockwell',
]

// ── Color picker inline ──────────────────────────────────────────
function ColorDot({
    color,
    label,
    onChange,
}: {
    color: string
    label: string
    onChange: (c: string) => void
}) {
    return (
        <label className="flex flex-col items-center gap-0.5 cursor-pointer group tooltip" data-tooltip={label}>
            <div
                className="w-6 h-6 rounded border-2 border-surface-border group-hover:border-gray-400 transition-colors"
                style={{ background: color }}
            />
            <input
                type="color"
                value={color}
                onChange={(e) => onChange(e.target.value)}
                className="sr-only"
            />
        </label>
    )
}

// ── Tool button ──────────────────────────────────────────────────
function ToolBtn({
    tool,
    active,
    onClick,
    children,
    label,
}: {
    tool: ToolMode
    active: boolean
    onClick: () => void
    children: React.ReactNode
    label: string
}) {
    return (
        <button
            onClick={onClick}
            className={`tool-btn p-2 rounded flex items-center justify-center transition-all tooltip ${active ? 'tool-btn-active' : 'text-gray-400 hover:text-white hover:bg-surface-hover'
                }`}
            data-tooltip={label}
        >
            {children}
        </button>
    )
}

// ── Separator ────────────────────────────────────────────────────
function Sep() {
    return <div className="w-px h-6 bg-surface-border mx-1" />
}

export default function Toolbar() {
    const {
        activeTool,
        setActiveTool,
        selectedElement,
        setSelectedElement,
    } = usePresenterStore()

    // Hidden file input ref for image upload
    const fileInputRef = useRef<HTMLInputElement>(null)

    const hasSelection = !!selectedElement?.id
    // Use Document Model type values
    const isText = selectedElement?.type === 'text'

    // ── Canvas actions via imperative ref ─────────────────────────
    const del = useCallback(() => canvasHandleRef.current?.deleteSelected(), [])
    const dup = useCallback(() => canvasHandleRef.current?.duplicateSelected(), [])
    const bringFwd = useCallback(() => canvasHandleRef.current?.bringForward(), [])
    const sendBck = useCallback(() => canvasHandleRef.current?.sendBackward(), [])

    // ── Image upload ──────────────────────────────────────────────
    const handleImageClick = useCallback(() => {
        fileInputRef.current?.click()
    }, [])

    const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return
        const reader = new FileReader()
        reader.onload = (ev) => {
            const dataUrl = ev.target?.result as string
            if (dataUrl) {
                canvasHandleRef.current?.addImage(dataUrl)
            }
        }
        reader.readAsDataURL(file)
        // Reset so same file can be picked again
        e.target.value = ''
    }, [])

    // ── Update canvas object property via Fabric global ──────────
    const updateCanvasProp = useCallback(
        (props: Record<string, unknown>) => {
            if (typeof window === 'undefined') return
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const fabricCanvas = (window as any).__fabricCanvas
            if (!fabricCanvas) return
            const obj = fabricCanvas.getActiveObject()
            if (!obj) return
            obj.set(props)
            fabricCanvas.renderAll()
        },
        []
    )

    const setFill = (color: string) => {
        updateCanvasProp({ fill: color })
        if (selectedElement) setSelectedElement({ ...selectedElement, fill: color })
    }

    const setStroke = (color: string) => {
        updateCanvasProp({ stroke: color })
        if (selectedElement) setSelectedElement({ ...selectedElement, stroke: color })
    }

    const toggleBold = () => {
        const next = selectedElement?.fontWeight === 'bold' ? 'normal' : 'bold'
        updateCanvasProp({ fontWeight: next })
        if (selectedElement) setSelectedElement({ ...selectedElement, fontWeight: next })
    }

    const toggleItalic = () => {
        const next = selectedElement?.fontStyle === 'italic' ? 'normal' : 'italic'
        updateCanvasProp({ fontStyle: next })
        if (selectedElement) setSelectedElement({ ...selectedElement, fontStyle: next })
    }

    const toggleUnderline = () => {
        const next = !selectedElement?.underline
        updateCanvasProp({ underline: next })
        if (selectedElement) setSelectedElement({ ...selectedElement, underline: next })
    }

    const setAlign = (align: string) => {
        updateCanvasProp({ textAlign: align })
        if (selectedElement) setSelectedElement({ ...selectedElement, textAlign: align })
    }

    const setFontSize = (size: number) => {
        const clamped = Math.max(6, Math.min(200, size))
        updateCanvasProp({ fontSize: clamped })
        if (selectedElement) setSelectedElement({ ...selectedElement, fontSize: clamped })
    }

    const setFontFamily = (family: string) => {
        updateCanvasProp({ fontFamily: family })
        if (selectedElement) setSelectedElement({ ...selectedElement, fontFamily: family })
    }

    const tools: { tool: ToolMode; icon: React.ReactNode; label: string; onClick?: () => void }[] = [
        { tool: 'select', icon: <MousePointer2 size={16} />, label: 'Select (V)' },
        {
            tool: 'text', icon: <Type size={16} />, label: 'Text (T)',
            onClick: () => {
                setActiveTool('text')
                canvasHandleRef.current?.addText()
                setActiveTool('select')
            },
        },
        {
            tool: 'rect', icon: <Square size={16} />, label: 'Rectangle (R)',
            onClick: () => {
                setActiveTool('rect')
                canvasHandleRef.current?.addShape('rect')
                setActiveTool('select')
            },
        },
        {
            tool: 'circle', icon: <Circle size={16} />, label: 'Circle (C)',
            onClick: () => {
                setActiveTool('circle')
                canvasHandleRef.current?.addShape('circle')
                setActiveTool('select')
            },
        },
        {
            tool: 'triangle', icon: <Triangle size={16} />, label: 'Triangle',
            onClick: () => {
                setActiveTool('triangle')
                canvasHandleRef.current?.addShape('triangle')
                setActiveTool('select')
            },
        },
        {
            tool: 'line', icon: <Minus size={16} />, label: 'Line (L)',
            onClick: () => {
                setActiveTool('line')
                canvasHandleRef.current?.addShape('line')
                setActiveTool('select')
            },
        },
        {
            tool: 'arrow', icon: <ArrowRight size={16} />, label: 'Arrow',
            onClick: () => {
                setActiveTool('arrow')
                canvasHandleRef.current?.addShape('arrow')
                setActiveTool('select')
            },
        },
        {
            tool: 'image',
            icon: <ImageIcon size={16} />,
            label: 'Add Image',
            onClick: handleImageClick,
        },
    ]

    return (
        <div
            className="flex items-center gap-1 px-3 h-11 border-b border-surface-border bg-surface-panel overflow-x-auto"
            style={{ flexShrink: 0 }}
        >
            {/* Hidden file input */}
            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="sr-only"
            />

            {/* Tool selector */}
            {tools.map(({ tool, icon, label, onClick }) => (
                <ToolBtn
                    key={tool}
                    tool={tool}
                    active={activeTool === tool}
                    onClick={onClick ?? (() => setActiveTool(tool))}
                    label={label}
                >
                    {icon}
                </ToolBtn>
            ))}

            <Sep />

            {/* Selection actions */}
            <button
                onClick={dup}
                disabled={!hasSelection}
                className="p-2 rounded text-gray-400 hover:text-white hover:bg-surface-hover disabled:opacity-30 transition-all tooltip"
                data-tooltip="Duplicate"
            >
                <Copy size={15} />
            </button>
            <button
                onClick={del}
                disabled={!hasSelection}
                className="p-2 rounded text-gray-400 hover:text-red-400 hover:bg-surface-hover disabled:opacity-30 transition-all tooltip"
                data-tooltip="Delete"
            >
                <Trash2 size={15} />
            </button>
            <button
                onClick={bringFwd}
                disabled={!hasSelection}
                className="p-2 rounded text-gray-400 hover:text-white hover:bg-surface-hover disabled:opacity-30 transition-all tooltip"
                data-tooltip="Bring forward"
            >
                <ArrowUp size={15} />
            </button>
            <button
                onClick={sendBck}
                disabled={!hasSelection}
                className="p-2 rounded text-gray-400 hover:text-white hover:bg-surface-hover disabled:opacity-30 transition-all tooltip"
                data-tooltip="Send backward"
            >
                <ArrowDown size={15} />
            </button>

            {/* Color pickers — always visible */}
            <Sep />
            <ColorDot
                color={selectedElement?.fill ?? '#DC2626'}
                label="Fill color"
                onChange={setFill}
            />
            <ColorDot
                color={selectedElement?.stroke ?? '#ffffff'}
                label="Stroke color"
                onChange={setStroke}
            />

            {/* Text formatting — only when text selected */}
            {isText && (
                <>
                    <Sep />
                    {/* Font family */}
                    <select
                        value={selectedElement?.fontFamily ?? 'Inter'}
                        onChange={(e) => setFontFamily(e.target.value)}
                        className="bg-surface-element border border-surface-border text-gray-200 text-xs rounded px-2 py-1 outline-none focus:border-accent"
                    >
                        {FONT_LIST.map((f) => (
                            <option key={f} value={f}>{f}</option>
                        ))}
                    </select>

                    {/* Font size with stepper */}
                    <div className="flex items-center">
                        <button
                            onClick={() => setFontSize((selectedElement?.fontSize ?? 18) - 1)}
                            className="px-1 py-1 text-gray-400 hover:text-white hover:bg-surface-hover rounded-l border border-surface-border"
                            title="Decrease font size"
                        >
                            <ChevronDown size={12} />
                        </button>
                        <input
                            type="number"
                            value={selectedElement?.fontSize ?? 18}
                            onChange={(e) => setFontSize(Number(e.target.value))}
                            className="bg-surface-element border-y border-surface-border text-gray-200 text-xs text-center outline-none focus:border-accent w-12 py-1"
                            min={6}
                            max={200}
                        />
                        <button
                            onClick={() => setFontSize((selectedElement?.fontSize ?? 18) + 1)}
                            className="px-1 py-1 text-gray-400 hover:text-white hover:bg-surface-hover rounded-r border border-surface-border"
                            title="Increase font size"
                        >
                            <ChevronUp size={12} />
                        </button>
                    </div>

                    <Sep />

                    {/* Bold / Italic / Underline */}
                    <button
                        onClick={toggleBold}
                        className={`p-2 rounded transition-all ${selectedElement?.fontWeight === 'bold' ? 'bg-accent text-white' : 'text-gray-400 hover:text-white hover:bg-surface-hover'}`}
                        title="Bold"
                    >
                        <Bold size={14} />
                    </button>
                    <button
                        onClick={toggleItalic}
                        className={`p-2 rounded transition-all ${selectedElement?.fontStyle === 'italic' ? 'bg-accent text-white' : 'text-gray-400 hover:text-white hover:bg-surface-hover'}`}
                        title="Italic"
                    >
                        <Italic size={14} />
                    </button>
                    <button
                        onClick={toggleUnderline}
                        className={`p-2 rounded transition-all ${selectedElement?.underline ? 'bg-accent text-white' : 'text-gray-400 hover:text-white hover:bg-surface-hover'}`}
                        title="Underline"
                    >
                        <Underline size={14} />
                    </button>

                    <Sep />

                    {/* Alignment */}
                    {[
                        { align: 'left', icon: <AlignLeft size={14} /> },
                        { align: 'center', icon: <AlignCenter size={14} /> },
                        { align: 'right', icon: <AlignRight size={14} /> },
                        { align: 'justify', icon: <AlignJustify size={14} /> },
                    ].map(({ align, icon }) => (
                        <button
                            key={align}
                            onClick={() => setAlign(align)}
                            className={`p-2 rounded transition-all ${selectedElement?.textAlign === align ? 'bg-accent text-white' : 'text-gray-400 hover:text-white hover:bg-surface-hover'}`}
                            title={`Align ${align}`}
                        >
                            {icon}
                        </button>
                    ))}
                </>
            )}

            {/* Stroke width + opacity for shapes */}
            {hasSelection && !isText && (
                <>
                    <Sep />
                    <label className="flex items-center gap-1.5 text-xs text-gray-400">
                        <span>Stroke</span>
                        <input
                            type="range"
                            min={0}
                            max={20}
                            value={selectedElement?.strokeWidth ?? 0}
                            onChange={(e) => {
                                const val = Number(e.target.value)
                                updateCanvasProp({ strokeWidth: val })
                                if (selectedElement) setSelectedElement({ ...selectedElement, strokeWidth: val })
                            }}
                            className="w-20 accent-red-600"
                        />
                        <span className="w-4 text-center">{selectedElement?.strokeWidth ?? 0}</span>
                    </label>

                    <label className="flex items-center gap-1.5 text-xs text-gray-400">
                        <span>Opacity</span>
                        <input
                            type="range"
                            min={0}
                            max={100}
                            value={Math.round((selectedElement?.opacity ?? 1) * 100)}
                            onChange={(e) => {
                                const val = Number(e.target.value) / 100
                                updateCanvasProp({ opacity: val })
                                if (selectedElement) setSelectedElement({ ...selectedElement, opacity: val })
                            }}
                            className="w-20 accent-red-600"
                        />
                    </label>
                </>
            )}
        </div>
    )
}
