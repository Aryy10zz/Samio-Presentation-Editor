/**
 * reorderElement.ts — Editor Command
 *
 * Moves an element one position forward (higher z) or backward (lower z)
 * within the slide's elements array, which determines default rendering order.
 * Receives the current Presentation and returns an updated copy.
 * Must NOT touch Fabric canvas objects.
 */

import type { Presentation } from '@/document/presentationSchema'

export function reorderElement(
    presentation: Presentation,
    slideId: string,
    elementId: string,
    direction: 'forward' | 'backward'
): Presentation {
    return {
        ...presentation,
        slides: presentation.slides.map((slide) => {
            if (slide.id !== slideId) return slide

            const elements = [...slide.elements]
            const idx = elements.findIndex((el) => el.id === elementId)
            if (idx === -1) return slide

            if (direction === 'forward' && idx < elements.length - 1) {
                // Swap with next element (renders on top)
                ;[elements[idx], elements[idx + 1]] = [elements[idx + 1], elements[idx]]
            } else if (direction === 'backward' && idx > 0) {
                // Swap with previous element (renders below)
                ;[elements[idx], elements[idx - 1]] = [elements[idx - 1], elements[idx]]
            }

            return { ...slide, elements }
        }),
    }
}
