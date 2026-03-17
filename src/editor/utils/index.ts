/**
 * src/editor/utils/index.ts
 *
 * Barrel for shared editor utilities.
 * Utilities are framework-agnostic pure functions used by controllers,
 * the rendering pipeline, and selection logic.
 */

export * from './geometry'
export * from './idUtils'
export { KeyboardManager, keyboardManager } from './keyboardManager'
export { SnapManager, snapManager } from './snapManager'
