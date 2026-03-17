/**
 * deleteElement.ts — Editor Command
 *
 * Removes an element by ID from the specified slide.
 * Receives the current Presentation and returns an updated copy.
 * Must NOT touch Fabric canvas objects.
 */

import type { Presentation } from '@/document/presentationSchema'

export function deleteElement(
    presentation: Presentation,
    slideId: string,
    elementId: string
): Presentation {
    return {
        ...presentation,
        slides: presentation.slides.map((slide) => {
            if (slide.id !== slideId) return slide
            return {
                ...slide,
                elements: slide.elements.filter((el) => el.id !== elementId),
            }
        }),
    }
}
