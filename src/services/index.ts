/**
 * src/services/index.ts
 *
 * Top-level barrel for the services layer.
 * UI components and API routes import from here.
 */

// PPTX import — browser + server
export { importPptxFile, parsePptxBuffer } from './import'

// PPTX export — browser + server
export { exportPresentationToPptx, downloadPptx } from './export'

// ONLYOFFICE conversion client — server-side only
export { onlyOfficeClient, OnlyOfficeClient } from './conversion'
export type { ConversionResult, OnlyOfficeFormat } from './conversion'
