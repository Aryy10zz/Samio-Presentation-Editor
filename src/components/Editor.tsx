'use client'

import React, { useEffect } from 'react'
import TopBar from './layout/TopBar'
import Toolbar from './layout/Toolbar'
import SlidePanel from './layout/SlidePanel'
import PropertiesPanel from './layout/PropertiesPanel'
import CanvasArea from './canvas/CanvasArea'
import TemplateModal from './TemplateModal'
import PresentationMode from './PresentationMode'
import { usePresenterStore } from '@/store/slideStore'

export default function Editor() {
    const { presentation, activeSlideId, setActiveSlide, isPresentMode } = usePresenterStore()
    const slides = presentation.slides

    // Ensure we always have a valid active slide
    useEffect(() => {
        if (!activeSlideId && slides.length > 0) {
            setActiveSlide(slides[0].id)
        }
    }, [activeSlideId, slides, setActiveSlide])

    return (
        <div className="flex flex-col h-screen overflow-hidden bg-surface">
            {/* Top bar */}
            <TopBar />

            {/* Toolbar */}
            <Toolbar />

            {/* Main content area */}
            <div className="flex flex-1 overflow-hidden">
                {/* Slide panel */}
                <SlidePanel />

                {/* Canvas area */}
                <CanvasArea />

                {/* Properties panel */}
                <PropertiesPanel />
            </div>

            {/* Modals */}
            <TemplateModal />

            {/* Fullscreen presentation overlay */}
            {isPresentMode && <PresentationMode />}
        </div>
    )
}
