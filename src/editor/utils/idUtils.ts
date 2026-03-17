/**
 * src/editor/utils/idUtils.ts
 *
 * Lightweight ID utilities used across the editor engine.
 */

import { v4 as uuidv4 } from 'uuid'

/** Generate a new random element ID. */
export function generateElementId(): string {
    return uuidv4()
}

/** Generate a new random slide ID. */
export function generateSlideId(): string {
    return uuidv4()
}

/** Generate a new random asset ID. */
export function generateAssetId(): string {
    return uuidv4()
}

/**
 * Return a stable "entity key" suitable for React lists or Map keys.
 * Currently an alias for the ID string itself.
 */
export function entityKey(id: string): string {
    return id
}
