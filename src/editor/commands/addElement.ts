/**
 * addElement.ts — Editor Command
 *
 * Adds a new element to the specified slide.
 * Receives the current Presentation and returns an updated copy.
 * Must NOT touch Fabric canvas objects.
 */

import type { Presentation } from '@/document/presentationSchema'
import type { SlideElement } from '@/document/elementModel'

export function addElement(
    presentation: Presentation,
    slideId: string,
    element: SlideElement
): Presentation {
    return {
        ...presentation,
        slides: presentation.slides.map((slide) =>
            slide.id === slideId
                ? { ...slide, elements: [...slide.elements, element] }
                : slide
        ),
    }
}
