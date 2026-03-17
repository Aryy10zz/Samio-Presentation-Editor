/**
 * src/editor/rendering/index.ts
 *
 * Barrel for the rendering sub-layer.
 * The rendering layer owns all Fabric canvas setup and the element-to-fabric
 * object translation pipeline.  It is kept separate from React components so
 * it can be unit-tested and reused (e.g. for off-screen export rendering).
 */

export { RenderingPipeline, renderingPipeline } from './renderingPipeline'
export { elementToFabricObject, fabricObjectToPatch, fabricObjectToVM } from './elementFactory'
