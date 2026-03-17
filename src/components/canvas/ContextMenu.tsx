'use client'

import React, { useEffect, useState } from 'react'
import { Copy, Trash2, ArrowUp, ArrowDown } from 'lucide-react'
import { usePresenterStore } from '@/store/slideStore'
import { canvasHandleRef } from './CanvasArea'

interface ContextMenuProps {
    x: number
    y: number
    onClose: () => void
}

export default function ContextMenu({ x, y, onClose }: ContextMenuProps) {
    const { selectedElement } = usePresenterStore()

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            onClose()
        }
        window.addEventListener('click', handleClickOutside)
        return () => window.removeEventListener('click', handleClickOutside)
    }, [onClose])

    if (!selectedElement) return null

    const handleAction = (action: () => void) => {
        action()
        onClose()
    }

    return (
        <div 
            className="absolute z-50 w-48 bg-surface-panel border border-surface-border rounded shadow-xl py-1 text-sm text-gray-200"
            style={{ left: x, top: y, padding: '4px' }}
            onContextMenu={(e) => e.preventDefault()}
        >
            <button
                className="w-full flex items-center gap-2 px-3 py-2 hover:bg-surface-hover rounded transition-colors text-left"
                onClick={(e) => { e.stopPropagation(); handleAction(() => canvasHandleRef.current?.bringForward()) }}
            >
                <ArrowUp size={14} className="text-gray-400" />
                <span>Bring to Front</span>
            </button>
            <button
                className="w-full flex items-center gap-2 px-3 py-2 hover:bg-surface-hover rounded transition-colors text-left"
                onClick={(e) => { e.stopPropagation(); handleAction(() => canvasHandleRef.current?.sendBackward()) }}
            >
                <ArrowDown size={14} className="text-gray-400" />
                <span>Send to Back</span>
            </button>
            
            <div className="h-px bg-surface-border my-1 mx-2"></div>
            
            <button
                className="w-full flex items-center gap-2 px-3 py-2 hover:bg-surface-hover rounded transition-colors text-left"
                onClick={(e) => { e.stopPropagation(); handleAction(() => canvasHandleRef.current?.duplicateSelected()) }}
            >
                <Copy size={14} className="text-gray-400" />
                <span>Duplicate</span>
            </button>
            <button
                className="w-full flex items-center gap-2 px-3 py-2 hover:bg-surface-hover text-red-400 hover:text-red-300 rounded transition-colors text-left"
                onClick={(e) => { e.stopPropagation(); handleAction(() => canvasHandleRef.current?.deleteSelected()) }}
            >
                <Trash2 size={14} />
                <span>Delete</span>
            </button>
        </div>
    )
}
