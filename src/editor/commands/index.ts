/**
 * index.ts — Editor Commands Barrel
 *
 * Re-exports all command functions under shorter aliases used by the store.
 * Each command is a pure function:
 *   (presentation: Presentation, ...args) => Presentation
 *
 * Commands only operate on the Document Model — they must never directly
 * manipulate Fabric canvas objects.
 */

export { addElement as addElementCmd } from './addElement'
export { updateElement as updateElementCmd } from './updateElement'
export { deleteElement as deleteElementCmd } from './deleteElement'
export { duplicateElement as duplicateElementCmd } from './duplicateElement'
export { reorderElement as reorderElementCmd } from './reorderElement'
