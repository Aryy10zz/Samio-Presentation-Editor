'use client'

import React from 'react'
import { usePresenterStore } from '@/store/slideStore'
import {
    Bold,
    Italic,
    Underline,
    AlignLeft,
    AlignCenter,
    AlignRight,
    AlignJustify,
} from 'lucide-react'

// Full 20-font list matching toolbar
const FONT_LIST = [
    'Helvetica', 'Calibri', 'Arial', 'Verdana', 'Tahoma',
    'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Nunito',
    'Poppins', 'Garamond', 'Georgia', 'Libre Baskerville', 'Palatino',
    'Playfair Display', 'Bebas Neue', 'Futura', 'Raleway', 'Rockwell',
]

// ── Section header ───────────────────────────────────────────────
function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <div>
            <p className="text-[10px] text-gray-500 uppercase tracking-wider mb-2">{title}</p>
            {children}
        </div>
    )
}

// ── Label row ────────────────────────────────────────────────────
function Row({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="flex items-center justify-between">
            <span className="text-xs text-gray-400">{label}</span>
            {children}
        </div>
    )
}

// ── Color swatch + native picker ─────────────────────────────────
function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
    const safe = value?.startsWith('#') ? value : '#DC2626'
    return (
        <label className="flex items-center gap-1 cursor-pointer">
            <div className="w-5 h-5 rounded border border-surface-border" style={{ background: safe }} />
            <input
                type="color"
                value={safe}
                onChange={(e) => onChange(e.target.value)}
                className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
            />
        </label>
    )
}

export default function PropertiesPanel() {
    const { selectedElement, setSelectedElement, activeSlideId, updateElement } = usePresenterStore()

    // ── Helper: update the Zustand VM and dispatch to Document Model ──────
    const updateProp = (props: Partial<typeof selectedElement & Record<string, unknown>>) => {
        if (!selectedElement) return
        const updated = { ...selectedElement, ...props } as typeof selectedElement
        setSelectedElement(updated)

        // Also write through to the Document Model store
        if (selectedElement.id && activeSlideId) {
            // Map the VM fields back to document model fields
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const patch: Record<string, any> = { ...props }
            // Rename for text elements: fill → color
            if (selectedElement.type === 'text' && 'fill' in patch) {
                patch.color = patch.fill
                delete patch.fill
            }
            updateElement(activeSlideId, selectedElement.id, patch)
        }

        // Also apply directly to the active Fabric object for immediate visual feedback
        if (typeof window !== 'undefined') {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const fabricCanvas = (window as any).__fabricCanvas
            if (fabricCanvas) {
                const obj = fabricCanvas.getActiveObject()
                if (obj) {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const fabricProps: Record<string, any> = { ...props }
                    if ('x' in fabricProps) { fabricProps.left = fabricProps.x; delete fabricProps.x }
                    if ('y' in fabricProps) { fabricProps.top = fabricProps.y; delete fabricProps.y }
                    // Map color → fill for text elements on the fabric side
                    if ('color' in fabricProps) { fabricProps.fill = fabricProps.color; delete fabricProps.color }
                    obj.set(fabricProps)
                    fabricCanvas.renderAll()
                }
            }
        }
    }

    // ── Empty state ───────────────────────────────────────────────
    if (!selectedElement) {
        return (
            <div
                className="flex flex-col border-l border-surface-border bg-surface-panel"
                style={{ width: 220, flexShrink: 0 }}
            >
                <div className="px-3 py-2 border-b border-surface-border">
                    <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Properties</span>
                </div>
                <div className="flex-1 flex items-center justify-center p-4">
                    <p className="text-xs text-gray-600 text-center leading-relaxed">
                        Select an element to edit its properties.
                    </p>
                </div>
            </div>
        )
    }

    // Type checks now use Document Model type values
    const isText = selectedElement.type === 'text'
    const isImage = selectedElement.type === 'image'
    const isShape = selectedElement.type === 'shape'

    return (
        <div
            className="flex flex-col border-l border-surface-border bg-surface-panel overflow-y-auto"
            style={{ width: 220, flexShrink: 0 }}
        >
            {/* Header */}
            <div className="px-3 py-2 border-b border-surface-border flex items-center justify-between">
                <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Properties</span>
                <div
                    className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider"
                    style={{ background: 'rgba(220,38,38,0.15)', color: '#DC2626' }}
                >
                    {selectedElement.type}
                </div>
            </div>

            <div className="p-3 flex flex-col gap-4">

                {/* ── TEXT PROPERTIES ────────────────────────────── */}
                {isText && (
                    <>
                        <Section title="Font">
                            <div className="flex flex-col gap-2">
                                {/* Font family */}
                                <select
                                    value={selectedElement.fontFamily ?? 'Inter'}
                                    onChange={(e) => updateProp({ fontFamily: e.target.value })}
                                    className="w-full bg-surface-element border border-surface-border text-gray-200 text-xs rounded px-2 py-1.5 outline-none focus:border-accent"
                                >
                                    {FONT_LIST.map((f) => (
                                        <option key={f} value={f}>{f}</option>
                                    ))}
                                </select>

                                {/* Font size */}
                                <div className="flex items-center gap-2">
                                    <span className="text-[10px] text-gray-500 w-14">Size</span>
                                    <div className="flex items-center flex-1">
                                        <button
                                            onClick={() => updateProp({ fontSize: Math.max(6, (selectedElement.fontSize ?? 18) - 1) })}
                                            className="px-1.5 py-1 text-gray-400 hover:text-white bg-surface-element border border-surface-border rounded-l text-xs"
                                        >−</button>
                                        <input
                                            type="number"
                                            value={selectedElement.fontSize ?? 18}
                                            onChange={(e) => updateProp({ fontSize: Math.max(6, Math.min(200, Number(e.target.value))) })}
                                            className="flex-1 min-w-0 bg-surface-element border-y border-surface-border text-gray-200 text-xs text-center outline-none py-1"
                                            min={6} max={200}
                                        />
                                        <button
                                            onClick={() => updateProp({ fontSize: Math.min(200, (selectedElement.fontSize ?? 18) + 1) })}
                                            className="px-1.5 py-1 text-gray-400 hover:text-white bg-surface-element border border-surface-border rounded-r text-xs"
                                        >+</button>
                                    </div>
                                </div>
                            </div>
                        </Section>

                        <Section title="Style">
                            <div className="flex gap-1">
                                {[
                                    { key: 'bold', icon: <Bold size={13} />, active: selectedElement.fontWeight === 'bold', onClick: () => updateProp({ fontWeight: selectedElement.fontWeight === 'bold' ? 'normal' : 'bold' }) },
                                    { key: 'italic', icon: <Italic size={13} />, active: selectedElement.fontStyle === 'italic', onClick: () => updateProp({ fontStyle: selectedElement.fontStyle === 'italic' ? 'normal' : 'italic' }) },
                                    { key: 'underline', icon: <Underline size={13} />, active: selectedElement.underline, onClick: () => updateProp({ underline: !selectedElement.underline }) },
                                ].map(({ key, icon, active, onClick }) => (
                                    <button
                                        key={key}
                                        onClick={onClick}
                                        className={`flex-1 py-1.5 rounded flex items-center justify-center transition-all ${active ? 'bg-accent text-white' : 'bg-surface-element text-gray-400 hover:text-white border border-surface-border'}`}
                                    >
                                        {icon}
                                    </button>
                                ))}
                            </div>
                        </Section>

                        <Section title="Alignment">
                            <div className="grid grid-cols-4 gap-1">
                                {[
                                    { align: 'left', icon: <AlignLeft size={13} /> },
                                    { align: 'center', icon: <AlignCenter size={13} /> },
                                    { align: 'right', icon: <AlignRight size={13} /> },
                                    { align: 'justify', icon: <AlignJustify size={13} /> },
                                ].map(({ align, icon }) => (
                                    <button
                                        key={align}
                                        onClick={() => updateProp({ textAlign: align })}
                                        className={`py-1.5 rounded flex items-center justify-center transition-all ${selectedElement.textAlign === align ? 'bg-accent text-white' : 'bg-surface-element text-gray-400 hover:text-white border border-surface-border'}`}
                                    >
                                        {icon}
                                    </button>
                                ))}
                            </div>
                        </Section>

                        <Section title="Text Color">
                            <Row label="Color">
                                <ColorPicker
                                    value={selectedElement.fill}
                                    onChange={(c) => updateProp({ fill: c })}
                                />
                            </Row>
                        </Section>

                        <Section title="Opacity">
                            <div className="flex items-center gap-2">
                                <input
                                    type="range" min={0} max={100}
                                    value={Math.round((selectedElement.opacity ?? 1) * 100)}
                                    onChange={(e) => updateProp({ opacity: Number(e.target.value) / 100 })}
                                    className="flex-1 accent-red-600"
                                />
                                <span className="text-xs text-gray-400 w-9 text-right">
                                    {Math.round((selectedElement.opacity ?? 1) * 100)}%
                                </span>
                            </div>
                        </Section>
                    </>
                )}

                {/* ── SHAPE PROPERTIES ───────────────────────────── */}
                {isShape && (
                    <>
                        <Section title="Fill">
                            <Row label="Color">
                                <ColorPicker
                                    value={selectedElement.fill}
                                    onChange={(c) => updateProp({ fill: c })}
                                />
                            </Row>
                        </Section>

                        <Section title="Stroke">
                            <div className="flex flex-col gap-2">
                                <Row label="Color">
                                    <ColorPicker
                                        value={selectedElement.stroke || '#ffffff'}
                                        onChange={(c) => updateProp({ stroke: c })}
                                    />
                                </Row>
                                <Row label="Width">
                                    <div className="flex items-center gap-2 flex-1 justify-end">
                                        <input
                                            type="range" min={0} max={20}
                                            value={selectedElement.strokeWidth ?? 0}
                                            onChange={(e) => updateProp({ strokeWidth: Number(e.target.value) })}
                                            className="w-20 accent-red-600"
                                        />
                                        <span className="text-xs text-gray-400 w-4 text-right">
                                            {selectedElement.strokeWidth ?? 0}
                                        </span>
                                    </div>
                                </Row>
                            </div>
                        </Section>

                        <Section title="Opacity">
                            <div className="flex items-center gap-2">
                                <input
                                    type="range" min={0} max={100}
                                    value={Math.round((selectedElement.opacity ?? 1) * 100)}
                                    onChange={(e) => updateProp({ opacity: Number(e.target.value) / 100 })}
                                    className="flex-1 accent-red-600"
                                />
                                <span className="text-xs text-gray-400 w-9 text-right">
                                    {Math.round((selectedElement.opacity ?? 1) * 100)}%
                                </span>
                            </div>
                        </Section>
                    </>
                )}

                {/* ── IMAGE PROPERTIES ───────────────────────────── */}
                {isImage && (
                    <Section title="Opacity">
                        <div className="flex items-center gap-2">
                            <input
                                type="range" min={0} max={100}
                                value={Math.round((selectedElement.opacity ?? 1) * 100)}
                                onChange={(e) => updateProp({ opacity: Number(e.target.value) / 100 })}
                                className="flex-1 accent-red-600"
                            />
                            <span className="text-xs text-gray-400 w-9 text-right">
                                {Math.round((selectedElement.opacity ?? 1) * 100)}%
                            </span>
                        </div>
                    </Section>
                )}

                {/* ── POSITION & SIZE (all elements) ─────────────── */}
                <div className="border-t border-surface-border pt-3">
                    <Section title="Position">
                        <div className="grid grid-cols-2 gap-2">
                            {[
                                { label: 'X', field: 'x' as const },
                                { label: 'Y', field: 'y' as const },
                            ].map(({ label, field }) => (
                                <label key={field} className="flex flex-col gap-0.5">
                                    <span className="text-[10px] text-gray-500">{label}</span>
                                    <input
                                        type="number"
                                        value={Math.round(selectedElement[field])}
                                        onChange={(e) => updateProp({ [field]: Number(e.target.value) })}
                                        className="prop-input"
                                    />
                                </label>
                            ))}
                        </div>
                    </Section>
                </div>

                <Section title="Size">
                    <div className="grid grid-cols-2 gap-2">
                        {[
                            { label: 'W', field: 'width' as const },
                            { label: 'H', field: 'height' as const },
                        ].map(({ label, field }) => (
                            <label key={field} className="flex flex-col gap-0.5">
                                <span className="text-[10px] text-gray-500">{label}</span>
                                <input
                                    type="number"
                                    value={Math.round(selectedElement[field])}
                                    onChange={(e) => updateProp({ [field]: Number(e.target.value) })}
                                    className="prop-input"
                                />
                            </label>
                        ))}
                    </div>
                </Section>

                <Section title="Rotation">
                    <div className="flex items-center gap-2">
                        <input
                            type="range" min={0} max={360}
                            value={selectedElement.angle}
                            onChange={(e) => updateProp({ angle: Number(e.target.value) })}
                            className="flex-1 accent-red-600"
                        />
                        <span className="text-xs text-gray-400 w-10 text-right">{selectedElement.angle}°</span>
                    </div>
                </Section>

            </div>
        </div>
    )
}
