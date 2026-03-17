/**
 * presentationSchema.ts
 *
 * Defines the top-level Document Model for an entire presentation.
 * A Presentation is the root data structure — it owns all slides and their
 * shared assets (uploaded images, etc.).
 *
 * This is the type that will eventually be serialised to / deserialised from
 * a .pptx file or a server-side database document.
 */

import type { Slide } from './slideModel'

// ─── Asset Registry ──────────────────────────────────────────────────────────

/**
 * Supported asset media types.
 * Extend this union as new media types (video, audio, …) are added.
 */
export type AssetType = 'image'

/**
 * A PresentationAsset represents a binary resource (e.g. an uploaded image)
 * that is stored once and referenced by many elements via `assetId`.
 *
 * Centralising assets avoids duplication when the same image is used on
 * multiple slides and makes it straightforward to inline assets in a .pptx
 * archive later.
 */
export interface PresentationAsset {
    /** Unique asset identifier (UUID). */
    id: string

    /** Media type of this asset. */
    type: AssetType

    /**
     * Fully-resolved URL (data-URL for local uploads, absolute URL for
     * remote resources).  This is what the renderer passes to
     * `fabric.Image.fromURL`.
     */
    url: string

    /**
     * Original filename provided by the user on upload, used for display
     * purposes only.
     */
    name?: string
}

// ─── Presentation ─────────────────────────────────────────────────────────────

export interface Presentation {
    /** Unique presentation identifier (UUID). */
    id: string

    /** Human-readable title displayed in the top bar. */
    title: string

    /**
     * Ordered list of slides.  The rendering order matches the array order.
     */
    slides: Slide[]

    /**
     * Shared asset registry for all media uploaded into this presentation.
     * Elements reference assets via `PresentationAsset.id` so that renaming,
     * deduplication, or remote CDN migration only requires updating one entry.
     */
    assets: PresentationAsset[]

    /**
     * Schema version string for future migrations, e.g. '1.0.0'.
     * Increment when the shape of this interface changes in a breaking way.
     */
    schemaVersion?: string
}
