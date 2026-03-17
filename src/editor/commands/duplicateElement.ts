/**
 * duplicateElement.ts — Editor Command
 *
 * Clones an element within the same slide, offset slightly so it's visible.
 * Receives the current Presentation and returns an updated copy.
 * Must NOT touch Fabric canvas objects.
 */

import { v4 as uuidv4 } from 'uuid'
import type { Presentation } from '@/document/presentationSchema'
import type { SlideElement } from '@/document/elementModel'

const DUPLICATE_OFFSET = 20

export function duplicateElement(
    presentation: Presentation,
    slideId: string,
    elementId: string
): Presentation {
    return {
        ...presentation,
        slides: presentation.slides.map((slide) => {
            if (slide.id !== slideId) return slide

            const original = slide.elements.find((el) => el.id === elementId)
            if (!original) return slide

            const clone: SlideElement = {
                ...JSON.parse(JSON.stringify(original)),
                id: uuidv4(),
                x: (original.x ?? 0) + DUPLICATE_OFFSET,
                y: (original.y ?? 0) + DUPLICATE_OFFSET,
                zIndex: (original.zIndex ?? 0) + 1,
            }

            return { ...slide, elements: [...slide.elements, clone] }
        }),
    }
}
