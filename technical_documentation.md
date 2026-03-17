# MyPowerPoint — Technical Documentation

A production-grade, web-based presentation editor modelled after Microsoft PowerPoint.

---

## 1. Tech Stack

| Concern | Library / Technology |
|---|---|
| Framework | **Next.js 14** (App Router, React 18, TypeScript 5) |
| State Management | **Zustand 4** — single source of truth for all document data |
| Canvas Rendering | **Fabric.js 5** — interactive object canvas, pure renderer |
| Styling | **Tailwind CSS 3** + CSS custom properties |
| Icons | **Lucide-React** |
| PPTX Export | **pptxgenjs 4** |
| PPTX Import | **JSZip 3** + **fast-xml-parser 5** (OOXML parsing) |
| Color Picker | **react-colorful** |
| ID Generation | **uuid v4** |
| Font Expansion | Google Fonts (20 typefaces loaded via `layout.tsx`) |
| PDF Export | **jspdf** (canvas → PDF) |

---

## 2. Architecture Overview

The project enforces a strict **unidirectional data flow**:

```
UI Components
     │  (dispatch actions)
     ▼
Zustand Store  ◄──────────────────────────────────┐
(Document Model)                                   │
     │  (state change triggers React effect)       │
     ▼                                             │
RenderingPipeline                                  │
(syncElements / renderSlide)                       │
     │                                             │
     ▼                                        persist
Fabric.js Canvas  ─── user interactions ───► TransformController
(pure renderer)        (drag, resize,         SelectionManager
                        text edit, etc.)      KeyboardManager
```

**Key invariant:** Fabric.js objects are **never** the source of truth. They are ephemeral render artifacts. All canonical data lives in Zustand.

---

## 3. Directory Structure

```
src/
├── app/                    Next.js App Router pages & API routes
│   ├── page.tsx            Root page (renders <Editor />)
│   ├── layout.tsx          Google Fonts, global metadata
│   ├── globals.css         CSS custom properties, Tailwind base
│   └── api/                Server-side API routes (PPTX import/export)
│
├── document/               📄 Document Model layer — pure TypeScript types
│   ├── presentationSchema.ts  Presentation, PresentationAsset
│   ├── slideModel.ts          Slide
│   └── elementModel.ts        SlideElement, TextElement, ShapeElement, ImageElement
│
├── store/
│   └── slideStore.ts       🗄️ Single Zustand store — all editor state
│
├── editor/                 🔧 Editor Engine — all interaction logic
│   ├── rendering/
│   │   ├── renderingPipeline.ts   Full render + incremental syncElements
│   │   └── elementFactory.ts     Model→Fabric and Fabric→Model translation
│   ├── controllers/
│   │   ├── transformController.ts  Drag/resize/rotate → store
│   │   └── layerController.ts      Z-order (bring forward / send backward)
│   ├── selection/
│   │   └── selectionManager.ts     Multi-select, Ctrl+A, selection sync
│   ├── commands/                   Pure functions that mutate Presentation
│   │   ├── addElement.ts
│   │   ├── updateElement.ts
│   │   ├── deleteElement.ts
│   │   ├── duplicateElement.ts
│   │   └── reorderElement.ts
│   └── utils/
│       ├── keyboardManager.ts      All keyboard shortcuts
│       ├── snapManager.ts          Alignment snap guides
│       ├── geometry.ts             Bounding-box math helpers
│       └── idUtils.ts              UUID helpers
│
├── components/             ⚛️ React UI layer
│   ├── Editor.tsx           Root editor layout shell
│   ├── PresentationMode.tsx Full-screen present mode
│   ├── TemplateModal.tsx     Template picker dialog
│   └── layout/
│       ├── TopBar.tsx        Title, undo/redo, zoom, export, present
│       ├── Toolbar.tsx       Tool selector + context-aware formatting
│       ├── SlidePanel.tsx    Left sidebar — slide thumbnails
│       └── PropertiesPanel.tsx  Right sidebar — element properties
│   └── canvas/
│       └── FabricCanvas.tsx  Canvas host + event wiring
│
├── services/               📦 File I/O services
│   ├── import/pptxImporter.ts   PPTX → Presentation (OOXML parser)
│   └── export/pptxExporter.ts   Presentation → PPTX (pptxgenjs)
│
└── lib/
    └── templates.ts         Built-in slide template library
```

---

## 4. Document Model (`src/document/`)

The document model is a set of **plain TypeScript interfaces** with zero external dependencies. It is the schema that everything else is derived from.

### `Presentation` (root)
```
Presentation
├── id: string           (UUID)
├── title: string
├── schemaVersion: string
├── assets: PresentationAsset[]   shared image registry
└── slides: Slide[]
```

### `Slide`
```
Slide
├── id: string
├── name: string
├── background: string   (CSS color)
├── elements: SlideElement[]
└── thumbnailDataUrl?    (renderer artifact, not canonical data)
```

### `SlideElement` (discriminated union)
```
SlideElement =
  | TextElement  { type:'text',  content, fontFamily, fontSize, color, ... }
  | ShapeElement { type:'shape', shapeType, fill, stroke, strokeWidth, ... }
  | ImageElement { type:'image', assetId }          ← resolves via assets[]
```

All elements share `BaseElement`: `id`, `x`, `y`, `width`, `height`, `rotation`, `opacity`, `zIndex`.

**Image indirection**: Images are stored once in `Presentation.assets` (as data-URLs) and referenced by `assetId`. This avoids duplication and simplifies CDN migration.

---

## 5. Zustand Store (`src/store/slideStore.ts`)

The store is the **single source of truth**. All UI components and the canvas renderer read from it, and all mutations flow through it.

### State shape
| Field | Purpose |
|---|---|
| `presentation` | Full `Presentation` document model |
| `activeSlideId` | Currently visible slide |
| `activeElementId` | ID of the focused element |
| `selectedElement` | Flat `SelectedElementVM` (UI binding — avoids union narrowing everywhere) |
| `activeTool` | Current tool mode: `select`, `text`, `rect`, `circle`, … |
| `zoom` | Canvas zoom factor (0.25 – 3.0) |
| `isPresentMode` | Whether full-screen presentation is active |
| `history[]` / `future[]` | Undo / redo stacks (full `Presentation` snapshots) |

### Mutation pattern
Every mutation uses an internal `applyPresentationPatch` helper:

1. Deep-clone the current presentation (`JSON.parse/stringify`)
2. Apply the updater function to the clone
3. Optionally push the *previous* state to `history[]` and clear `future[]`
4. Set the new state

**Commands** (`src/editor/commands/`) are pure functions:
```ts
(presentation: Presentation, ...args) => Presentation
```
The store calls them inside `applyPresentationPatch`. This makes every mutation unit-testable without a store.

### Undo / Redo
```
snapshot()          → push current Presentation to history[], clear future[]
undo()              → pop history → present; push old present to future[]
redo()              → pop future  → present; push old present to history[]
```
Callers call `snapshot()` **before** a user action (drag start, element creation) — not after — so the undo stack always holds the pre-action state.

### SelectedElementVM
A **flattened mirror** of the active element. The full document model uses a discriminated union (`TextElement | ShapeElement | …`), which would require type narrowing everywhere in the UI. The VM flattens all possible fields into one interface that form controls can bind against directly. It is populated by `fabricObjectToVM()` after every selection change.

---

## 6. Fabric.js Rendering (`src/editor/rendering/`)

Fabric.js is used **only** as a renderer and interaction layer. It never owns canonical data.

### `elementFactory.ts` — bidirectional translation

**Model → Fabric** (`elementToFabricObject`)

| Element type | Fabric object |
|---|---|
| `TextElement` | `fabric.Textbox` with `editable: true` |
| `ShapeElement (rect)` | `fabric.Rect` |
| `ShapeElement (circle)` | `fabric.Circle` |
| `ShapeElement (triangle)` | `fabric.Triangle` |
| `ImageElement` | `fabric.Image.fromURL()` with `scaleX/scaleY` computed to fit bounding box while preserving aspect ratio |

**Fabric → Model** (`fabricObjectToPatch`)
Extracts geometry (`left/top` → `x/y`, `getScaledWidth/Height` → `width/height`) and type-specific style properties back into a `Partial<SlideElement>` patch.

### `renderingPipeline.ts` — two render modes

**`renderSlide(slide)`** — full re-render (slow path)
- Used on: slide switch, template load, undo/redo
- Clears canvas, iterates `slide.elements`, calls `elementToFabricObject` for each

**`syncElements(elements)`** — incremental sync (fast path)
- Used on: property changes, element add/delete from external source
- Algorithm:
  1. Build `Map<id, fabricObj>` of current canvas objects
  2. Remove stale objects whose IDs are gone from model
  3. For each element in model: update in-place if existing, else create new
  4. Reorder `canvas._objects` to match model z-order
  5. Single `renderAll()`

**Text editing guard** (`editingIds: Set<string>`)
When a textbox is actively being edited by the user:
- `enterEditing(id)` adds it to `editingIds`
- `_updateFabricObject` skips overwriting `text`/`width` for editing objects
- `exitEditing(id)` releases the guard, then `persistCanvas()` writes final text to store

This prevents the re-render loop: `keystroke → object:modified → updateElement → activeSlide.elements changes → syncElements → _updateFabricObject overwrites text`.

---

## 7. FabricCanvas Component (`src/components/canvas/FabricCanvas.tsx`)

The React component that hosts the `<canvas>` element and wires everything together.

### Initialization (run once on mount)
1. Dynamically imports Fabric.js (`await import('fabric')`)
2. Creates `fabric.Canvas` with red selection handles
3. Attaches all engine singletons: `selectionManager`, `transformController`, `layerController`, `renderingPipeline`, `snapManager`, `keyboardManager`
4. Registers canvas event handlers (see below)
5. Renders the initial slide

### Event → Action mapping

| Fabric event | Handler |
|---|---|
| `selection:created/updated` | `selectionManager.onFabricSelectionCreated()` → updates store `selectedElement` |
| `selection:cleared` | `selectionManager.onFabricSelectionCleared()` → clears selection |
| `object:modified` | `persistCanvas()` → syncs all objects back to store + schedules thumbnail |
| `text:editing:entered` | `renderingPipeline.enterEditing(id)` — activates text guard |
| `text:editing:exited` | `renderingPipeline.exitEditing(id)` then `persistCanvas()` — commits text |
| `mouse:dblclick` | `target.enterEditing()` → activates Fabric inline text editor |
| `object:scaling` | For textboxes: expands `width`, resets `scaleX/Y` to 1 (no font stretch) |
| `mouse:down` (non-select tool) | `spawnElement(ptr, tool)` → adds to Document Model |

### React effects
| Effect watches | Action |
|---|---|
| `[]` (mount) | Initialization |
| `activeSlideId` | Slide switch: persist outgoing thumbnail, call `renderSlide()` on incoming |
| `activeSlide?.elements, ?.background` | `renderingPipeline.syncElements()` — incremental update |
| `zoom` | `canvas.setZoom()` + resize canvas DOM element |
| `activeTool` | Toggle `isDrawingMode`, cursor, and element `selectable/evented` flags |

### Imperative handle (`ref`)
The component exposes a `CanvasHandle` ref consumed by Toolbar buttons:
`addText()`, `addShape()`, `addImage()`, `deleteSelected()`, `duplicateSelected()`, `bringForward()`, `sendBackward()`, `exportSlideDataUrl()`, `setBackground()`

---

## 8. Editor Engine Singletons (`src/editor/`)

All engine classes are instantiated once as **module-level singletons**. They attach/detach to the Fabric canvas on mount/unmount.

### `TransformController`
Listens to `object:moving`, `object:scaling`, `object:rotating`, `object:modified`.
- Takes a single undo `snapshot()` at the START of each drag gesture (`snapshotTaken` guard)
- On `object:modified`: reads final Fabric state, calls `updateElement()` in store
- Handles both single-object and multi-select `activeSelection` cases

### `LayerController`
- `bringForward(slideId, elementId)` / `sendBackward()`: reorders the `elements[]` array in the store via `reorderElementCmd`, then immediately reorders `canvas._objects` to match

### `SelectionManager`
- `onFabricSelectionCreated()`: maps selected canvas objects → store (`setSelectedElement`, `setActiveElement`)
- `clearSelection()` / `selectAll()`: bulk select/deselect
- Handles `Ctrl+A` via cross-module import

### `KeyboardManager`
Global `window.addEventListener('keydown')` handler. Never fires during Fabric text editing (`isEditing` guard) or inside `<input>`/`<textarea>`.

| Shortcut | Action |
|---|---|
| `Ctrl+Z` | Undo |
| `Ctrl+Shift+Z` / `Ctrl+Y` | Redo |
| `Ctrl+C / X / V` | Copy / Cut / Paste (in-memory clipboard, offset by 20px) |
| `Ctrl+D` | Duplicate selected element |
| `Ctrl+A` | Select all elements on current slide |
| `Delete / Backspace` | Delete selected element |
| `Escape` | Deselect, reset to Select tool |
| `Arrow keys` | Nudge 8px; `+Shift` = 20px; `+Alt` = 1px |

### `SnapManager`
Active during `object:moving`. Computes snap targets:
- Slide edges and center (left, right, top, bottom, vertical/horizontal center)
- All other elements' edges and centers

Draws temporary red dashed `fabric.Line` guides directly on the canvas. Guides are removed on `object:modified` / `mouse:up`. The Document Model is **not touched** during snap — only the Fabric object position is adjusted live. The final committed position is whatever `TransformController` reads on `object:modified`.

---

## 9. UI Components (`src/components/layout/`)

### `TopBar.tsx`
- Inline-editable presentation title (updates `setPresentationTitle`)
- Undo / Redo buttons with `Ctrl+Z/Y` equivalents
- Zoom slider (25% – 300%)
- **Export PPTX**: calls `/api/export` route → streams PPTX → `URL.createObjectURL` download
- **Export PDF**: calls `canvas.toDataURL()` per slide → `jspdf` → download
- **Import PPTX**: file input → `/api/import` route → store hydration
- **Present** button → `setPresentMode(true)` → renders `<PresentationMode />`

### `Toolbar.tsx` (secondary toolbar below TopBar)
Context-aware — shows different controls based on selected element type:
- **Drawing tools**: `select`, `text`, `rect`, `circle`, `triangle`, `line`, `arrow`, `image`
- **Always visible**: Fill color picker, stroke color picker, Duplicate, Delete, Bring Forward, Send Backward
- **Text selected**: Font family (20 fonts), font size stepper, Bold, Italic, Underline, Align (L/C/R/J)
- **Shape/image selected**: Stroke width slider, Opacity slider

Toolbar controls update Fabric objects **directly via `window.__fabricCanvas`** for instant visual feedback, and also update the `selectedElement` VM in the store so the UI stays in sync.

### `SlidePanel.tsx` (left sidebar)
- Lists slide thumbnails (low-res data-URL captured at 0.2× multiplier after every mutation)
- Click → `setActiveSlide()`
- Inline controls on active slide: **Add slide**, **Duplicate slide**, **Delete slide**
- Drag-to-reorder (updates `reorderSlides`)

### `PropertiesPanel.tsx` (right sidebar)
Numeric property editor for precise positioning. Shows `x`, `y`, `width`, `height`, `rotation`, `opacity` fields. Updates go to `updateElement()` in the store.

### `PresentationMode.tsx`
Full-screen slideshow using the **native Fullscreen API** (`element.requestFullscreen()`). Renders each slide at high-DPI by scaling the `FabricCanvas` to fill the screen. Navigation: arrow keys, Space (next), Escape (exit). Slide counter and navigation arrows overlaid.

---

## 10. PPTX Import (`src/services/import/pptxImporter.ts`)

**Library**: JSZip + fast-xml-parser  
**Entry point**: `importPptxFile(file: File): Promise<Presentation>`

### Pipeline
1. Read `.pptx` as `ArrayBuffer`
2. Unzip with **JSZip** (a `.pptx` is a ZIP archive)
3. Parse `ppt/presentation.xml` to get slide count
4. For each slide `ppt/slides/slide{n}.xml`:
   - Parse slide relationship file (`_rels/slide{n}.xml.rels`) to extract image rIds → embed image bytes as base64 data-URLs → register in `assets[]`
   - Parse slide XML using **fast-xml-parser** to extract `p:sp` (shapes/text) and `p:pic` (images)
   - Map OOXML geometry (EMU) to canvas pixels: `emuToPxX = (emu / 9_144_000) × 760`
5. Return a `Presentation` object

### Coordinate conversion
```
PPTX standard canvas: 9,144,000 × 5,143,500 EMU (10″ × 5.625″)
Editor canvas:        760 × 427 px
Scale: x_px = (x_emu / 9_144_000) × 760
```

### Supported / Unsupported
| Supported | Not supported |
|---|---|
| Text placeholders & text boxes | Charts, SmartArt |
| Preset shapes (rect, roundRect, ellipse, triangle) | Tables, connectors, groups |
| Inline raster images | Videos, audio, animations |
| Font size, bold, italic, underline, color, alignment | Complex paragraph styles |
| Slide background solid color | Gradient / image backgrounds |

---

## 11. PPTX Export (`src/services/export/pptxExporter.ts`)

**Library**: pptxgenjs  
**Entry point**: `exportPresentationToPptx(presentation): Promise<ArrayBuffer>`

### Pipeline
1. Create `pptxgen` instance, set title/author metadata
2. Define custom layout `10″ × 5.625″` (matches editor aspect ratio)
3. Build `Map<assetId, dataUrl>` from `presentation.assets`
4. For each `Slide`:
   - `slide.background = toHex(background)`
   - For each `SlideElement`: dispatch to `addTextElement` / `addShapeElement` / `addImageElement`
5. `pptx.write({ outputType: 'arraybuffer' })` → stream to client

### Coordinate conversion (reverse of import)
```
x_inches = (x_px / 760) × 10
y_inches = (y_px / 427) × 5.625
```

### Shape mapping
| Our `shapeType` | pptxgenjs shape |
|---|---|
| `rect` | `ShapeType.rect` |
| `circle` | `ShapeType.ellipse` |
| `triangle` | `ShapeType.triangle` |

---

## 12. Data Flow — End-to-End Example

**User drags an element:**
1. Fabric fires `object:moving` repeatedly
2. `TransformController._handleMoving` → calls `snapshot()` on first event only
3. `SnapManager._handleMoving` → adjusts `obj.left/top` live, draws guide lines
4. User releases mouse → Fabric fires `object:modified`
5. `TransformController._handleModified` → calls `updateElement(slideId, id, patch)`
6. Zustand store: `applyPresentationPatch` → new `Presentation` state, no history push
7. React effect `[activeSlide.elements]` fires → `renderingPipeline.syncElements()`
   - `_updateFabricObject` finds the element by ID and calls `obj.set({left, top, ...})`
   - `canvas.renderAll()`
8. `persistCanvas()` also fires → calls `updateElement` once more (idempotent)
9. Thumbnail scheduled 400ms after last event

---

## 13. Canvas Coordinate System

| Concept | Value |
|---|---|
| Logical canvas size | 760 × 427 px |
| Aspect ratio | 16:9 (matches standard PowerPoint widescreen) |
| Zoom range | 25% – 300% |
| Zoom implementation | `canvas.setZoom(zoom)` + resize DOM canvas element |
| Coordinates in store | Logical pixels (zoom-independent) |
| Coordinates in Fabric | Logical pixels × zoom (Fabric handles the transform) |

---

## 14. Key Design Decisions

| Decision | Rationale |
|---|---|
| Zustand as single source of truth (not Fabric) | Fabric objects are ephemeral; model survives slide switches, undo, export |
| `syncElements` partial-update over full re-render | Preserves selection handles and avoids flicker on every property change |
| `editingIds` guard in `RenderingPipeline` | Prevents re-render loop that discards keystrokes mid-editing |
| Fabric images sized via `scaleX/scaleY`, not `width/height` | Fabric Image ignores raw `width`/`height` — must use scale |
| In-memory clipboard (not system clipboard) | Avoids async permission APIs; sufficient for same-tab use |
| Snap applied to Fabric directly during drag | Store is only written at gesture end — avoids undo-stack pollution |
| `window.__fabricCanvas` global | Enables cross-module access to canvas (e.g. Toolbar, KeyboardManager) without prop-drilling |
| `snapshot()` called before actions, not after | Undo stack holds pre-action state, matching user expectation |
| Pure command functions in `src/editor/commands/` | Testable without React/Fabric/Zustand; isolates business logic |
