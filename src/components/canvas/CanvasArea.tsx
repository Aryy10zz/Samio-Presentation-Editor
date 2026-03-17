'use client'

import React, { useRef } from 'react'
import FabricCanvas, { type CanvasHandle } from './FabricCanvas'
import ContextMenu from './ContextMenu'
import { usePresenterStore } from '@/store/slideStore'
import { ZoomIn, ZoomOut, Maximize2 } from 'lucide-react'

export const canvasHandleRef: React.MutableRefObject<CanvasHandle | null> = { current: null }

const SLIDE_W = 760
const SLIDE_H = 427

export default function CanvasArea() {
    const internalRef = useRef<CanvasHandle>(null)
    const { zoom, setZoom } = usePresenterStore()
    const [contextMenu, setContextMenu] = React.useState<{ x: number; y: number } | null>(null)

    // Assign to shared ref so toolbar can access it
    React.useEffect(() => {
        canvasHandleRef.current = internalRef.current
    })

    const scaledW = SLIDE_W * zoom
    const scaledH = SLIDE_H * zoom

    const handleContextMenu = (e: React.MouseEvent) => {
        e.preventDefault()
        const { selectedElement } = usePresenterStore.getState()
        if (selectedElement) {
            setContextMenu({ x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY })
        }
    }

    return (
        <div className="flex-1 flex flex-col overflow-hidden">
            {/* Dotted canvas background, scrollable */}
            <div
                className="flex-1 canvas-bg overflow-auto"
                style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 60px' }}
            >
                {/*
                    CRITICAL: This div MUST NOT have overflow:hidden or any CSS that
                    could intercept mouse events before they hit the <canvas>.
                    The only child is <FabricCanvas> which renders a raw <canvas> tag.
                    The ContextMenu is position:absolute and uses pointer-events:none
                    on its invisible backdrop.
                */}
                <div
                    style={{
                        width: scaledW,
                        height: scaledH,
                        flexShrink: 0,
                        position: 'relative',
                        boxShadow: '0 8px 60px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.06)',
                        borderRadius: 4,
                    }}
                    onContextMenu={handleContextMenu}
                >
                    {/* The raw Fabric canvas — no wrapper div, no extra layers */}
                    <FabricCanvas ref={internalRef} />

                    {/* ContextMenu floats absolutely inside this relative wrapper */}
                    {contextMenu && (
                        <ContextMenu
                            x={contextMenu.x}
                            y={contextMenu.y}
                            onClose={() => setContextMenu(null)}
                        />
                    )}
                </div>
            </div>

            {/* Zoom controls */}
            <div className="flex items-center justify-center gap-2 py-2 border-t border-surface-border bg-surface-panel">
                <button
                    onClick={() => setZoom(Math.max(0.25, zoom - 0.1))}
                    className="p-1.5 rounded hover:bg-surface-hover text-gray-400 hover:text-white transition-colors"
                    title="Zoom out"
                >
                    <ZoomOut size={14} />
                </button>
                <span className="text-xs text-gray-400 w-14 text-center select-none">
                    {Math.round(zoom * 100)}%
                </span>
                <button
                    onClick={() => setZoom(Math.min(3, zoom + 0.1))}
                    className="p-1.5 rounded hover:bg-surface-hover text-gray-400 hover:text-white transition-colors"
                    title="Zoom in"
                >
                    <ZoomIn size={14} />
                </button>
                <button
                    onClick={() => setZoom(1)}
                    className="p-1.5 rounded hover:bg-surface-hover text-gray-400 hover:text-white transition-colors"
                    title="Reset zoom"
                >
                    <Maximize2 size={14} />
                </button>
            </div>
        </div>
    )
}
