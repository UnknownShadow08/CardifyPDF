# CardifyPDF Architecture Guide

This document is a concise map for developers and AI agents working on **CardifyPDF**.

## Design Principles
1. **Pure Core (`src/core/`)**: All PDF parsing, layout math, LRU caching, zoom math, OCR, and Flash-Vault persistence/export logic live in pure TypeScript with **zero React dependencies**.
2. **True Virtualization for 500+ Pages**: Only visible pages + `OVERSCAN_PAGES` (`2` above, `2` below) are mounted in the DOM. Layout positions use GPU-composited `transform: translate3d(-50%, top, 0)`.
3. **Zero-Jump Page Cuts & 1-Frame Sync**: `PageLayoutEngine` initializes all page slots immediately using page 1's dimensions, refines dimensions lazily with scroll compensation, and `PdfViewport` flushes pending zoom scroll offsets inside `useLayoutEffect` before recomputing the visible range.
4. **Cancellable Priority Rendering & Bounded Memory**: `RenderScheduler` enforces a 96 MB `ImageBitmap` cache cap (`MAX_CACHE_BYTES`), uses persistent `1100px` base canvases + sharp `OffscreenCanvas` overlays/tiles, and `PdfDocumentService` bounds `PDFPageProxy` instances to 10 via `page.cleanup()`.
5. **AI Flash-Vault Workflow**: PDF selections (`Shift+Q` OCR / `Shift+W` Crop + `Enter`) generate structured Q&A flashcards with unique `FID`s, linked `images/` PNG blobs in IndexedDB, metadata in `localStorage`, and ZIP export (`data.json` + `images/`).

## Directory Map

```text
src/
├── core/
│   ├── cache/
│   │   └── LRUCache.ts              # Generic bounded LRU cache with eviction callback
│   ├── flashcards/
│   │   ├── chapters.ts              # Physics (32), Chemistry (35), Maths (32) chapter lists + search
│   │   ├── FlashcardAiService.ts    # Fixed-prompt Gemini JSON Q&A converter + parser
│   │   ├── FlashVaultStorage.ts     # localStorage JSON + IndexedDB image blobs + JSZip export
│   │   └── types.ts                 # FID generator, imagePath helpers, 4-input completeness check
│   ├── ocr/
│   │   ├── imagePreprocess.ts       # Watermark stripping + contrast enhancement
│   │   ├── latexRenderer.ts         # KaTeX inline/display LaTeX HTML renderer
│   │   ├── OcrService.ts            # Hybrid vector text + Tesseract fallback
│   │   └── pdfTextExtractor.ts      # Spatial PDF vector text extractor with gap detection
│   ├── pdf/
│   │   ├── PageLayoutEngine.ts      # O(log N) virtualizer + exact page-relative zoom anchoring
│   │   ├── PdfDocumentService.ts    # pdfjs-dist worker setup, bounded page cache, outline loader
│   │   ├── RegionCaptureService.ts  # High-DPI region cropper from PDF pages
│   │   ├── RenderScheduler.ts       # Byte-budgeted OffscreenCanvas tile/full-page renderer
│   │   ├── samplePdfGenerator.ts    # In-memory 250-page benchmark PDF generator
│   │   └── tileMath.ts              # Viewport-clipped tile bounds calculator
│   └── zoom/
│       └── zoomMath.ts              # Exponential wheel zoom + cursor-anchored math
├── state/
│   ├── useFlashVault.ts             # Flash-Vault state, direct-paste targeting, AI flow, ZIP export
│   └── usePdfViewer.ts              # PDF document, layout, zoom, and capture state hook
├── components/
│   ├── EmptyState.tsx               # Drag-and-drop prompt + 250-page benchmark launcher
│   ├── ExportVaultModal.tsx         # ZIP file naming, clear-after-export option, capacity prompt
│   ├── FlashcardEditorCard.tsx      # 4-input card editor (Enter navigation, Ctrl+Enter save)
│   ├── FlashVaultSidebar.tsx        # FLASH-VAULT sidebar, API key config, card list
│   ├── OutlineSidebar.tsx           # Collapsible outline bookmarks + quick page grid
│   ├── PdfPageSlot.tsx              # Persistent base canvas + sharp tile overlay
│   ├── PdfViewport.tsx              # Virtualized scroll container, zoom, drag-to-pan, selector box
│   └── Toolbar.tsx                  # File open, page jump, zoom controls, OCR/Crop/Vault toggles
├── tests/
│   ├── flashcards.test.ts
│   ├── LRUCache.test.ts
│   ├── PageLayoutEngine.test.ts
│   ├── tileMath.test.ts
│   └── zoomMath.test.ts
├── App.tsx                          # Top-level layout, keyboard shortcuts, fullscreen, dropzone
└── main.tsx
```
