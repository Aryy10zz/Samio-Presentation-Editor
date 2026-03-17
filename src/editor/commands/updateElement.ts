/**
 * updateElement.ts — Editor Command
 *
 * Applies a partial patch to an existing element on the specified slide.
 * Receives the current Presentation and returns an updated copy.
 * Must NOT touch Fabric canvas objects.
 */

import type { Presentation } from '@/document/presentationSchema'
import type { SlideElement } from '@/document/elementModel'

export function updateElement(
    presentation: Presentation,
    slideId: string,
    elementId: string,
    patch: Partial<SlideElement>
): Presentation {
    return {
        ...presentation,
        slides: presentation.slides.map((slide) => {
            if (slide.id !== slideId) return slide
            return {
                ...slide,
                elements: slide.elements.map((el) =>
                    el.id === elementId
                        ? // Type cast required: TypeScript can't widen a discriminated union
                          // patch automatically. The caller is expected to supply a
                          // type-compatible patch, e.g. only TextElement fields on a text el.
                          ({ ...el, ...patch } as SlideElement)
                        : el
                ),
            }
        }),
    }
}
