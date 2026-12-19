import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  PageLayoutEngine,
  type PageSlot,
  type VisiblePageRange,
} from '../core/pdf/PageLayoutEngine';
import { PdfDocumentService, type OutlineNode } from '../core/pdf/PdfDocumentService';
import { RenderScheduler } from '../core/pdf/RenderScheduler';
import { capturePdfRegion, type ContentRect } from '../core/pdf/RegionCaptureService';
import {
  buildPdfProgressKey,
  loadReadingProgress,
  saveReadingProgress,
} from '../core/pdf/readingProgressStorage';
import { generateBenchmarkPdf } from '../core/pdf/samplePdfGenerator';
import { getSavedOpenRouterApiKey } from '../core/flashcards/FlashcardAiService';
import { OcrService } from '../core/ocr/OcrService';
import { clampZoom, stepZoom } from '../core/zoom/zoomMath';

export type FitMode = 'manual' | 'width' | 'height' | 'page';
export type CaptureMode = 'none' | 'ocr' | 'image';

export interface RawPdfCapture {
  mode: 'ocr' | 'image';
  pageNumber: number;
  imageBlob: Blob;
  ocrText?: string;
}

export const HORIZONTAL_PADDING = 32;

export interface PdfViewerState {
  isLoading: boolean;
  error: string | null;
  title: string;
  numPages: number;
  currentPage: number;
  scale: number;
  fitMode: FitMode;
  outline: OutlineNode[];
  totalHeight: number;
  maxPageWidth: number;
  layoutVersion: number;
}

export function usePdfViewer(viewportRef: React.RefObject<HTMLDivElement | null>) {
  const documentServiceRef = useRef<PdfDocumentService | null>(null);
  const layoutEngineRef = useRef<PageLayoutEngine | null>(null);
  const schedulerRef = useRef<RenderScheduler | null>(null);
  const ocrServiceRef = useRef<OcrService | null>(null);
  const dimensionAbortRef = useRef<{ aborted: boolean }>({ aborted: false });
  const pendingScrollRef = useRef<{ left: number; top: number } | null>(null);
  const activeDocKeyRef = useRef<string | null>(null);

  if (!documentServiceRef.current) {
    documentServiceRef.current = new PdfDocumentService();
  }
  if (!layoutEngineRef.current) {
    layoutEngineRef.current = new PageLayoutEngine({
      pageGap: 16,
      paddingTop: 24,
      paddingBottom: 48,
    });
  }
  if (!schedulerRef.current) {
    schedulerRef.current = new RenderScheduler(documentServiceRef.current);
  }
  if (!ocrServiceRef.current) {
    ocrServiceRef.current = new OcrService();
  }

  const [state, setState] = useState<PdfViewerState>({
    isLoading: false,
    error: null,
    title: '',
    numPages: 0,
    currentPage: 1,
    scale: 1.0,
    fitMode: 'width',
    outline: [],
    totalHeight: 0,
    maxPageWidth: 0,
    layoutVersion: 0,
  });

  const flushPendingScroll = useCallback(() => {
    const pending = pendingScrollRef.current;
    const el = viewportRef.current;
    if (pending && el) {
      el.scrollLeft = pending.left;
      el.scrollTop = pending.top;
      pendingScrollRef.current = null;
    }
  }, [viewportRef]);

  // Apply any pending scroll adjustment synchronously after React commits new layout dimensions
  // so cursor-anchored zoom and dimension-refinement happen in the same paint frame.
  useLayoutEffect(() => {
    flushPendingScroll();
  }, [state.scale, state.layoutVersion, flushPendingScroll]);

  useEffect(() => {
    schedulerRef.current?.revive();
    return () => {
      dimensionAbortRef.current.aborted = true;
      schedulerRef.current?.dispose();
      void ocrServiceRef.current?.dispose();
      void documentServiceRef.current?.destroy();
    };
  }, []);

  // Persist last read page and zoom scale per PDF in localStorage (debounced)
  useEffect(() => {
    const docKey = activeDocKeyRef.current;
    if (!docKey || state.numPages === 0) return;

    const timer = window.setTimeout(() => {
      saveReadingProgress(docKey, state.currentPage, state.scale);
    }, 300);

    return () => window.clearTimeout(timer);
  }, [state.currentPage, state.scale, state.numPages]);

  const computeFitScale = useCallback((mode: FitMode): number => {
    const el = viewportRef.current;
    const engine = layoutEngineRef.current;
    if (!el || !engine || engine.getPageCount() === 0) return 1.0;

    const slot0 = engine.getSlot(0);
    const baseWidth = engine.getMaxPageWidth() || 612;
    const baseHeight = slot0 ? slot0.height / engine.getScale() : 792;

    if (mode === 'width') {
      const availableW = Math.max(200, el.clientWidth - HORIZONTAL_PADDING * 2);
      return clampZoom(availableW / baseWidth);
    }
    if (mode === 'height') {
      const availableH = Math.max(200, el.clientHeight - 48);
      return clampZoom(availableH / baseHeight);
    }
    if (mode === 'page') {
      const availableW = Math.max(200, el.clientWidth - HORIZONTAL_PADDING * 2);
      const availableH = Math.max(200, el.clientHeight - 48);
      return clampZoom(Math.min(availableW / baseWidth, availableH / baseHeight));
    }
    return engine.getScale();
  }, [viewportRef]);

  const startBackgroundDimensionScan = useCallback(
    (numPages: number) => {
      dimensionAbortRef.current.aborted = true;
      const token = { aborted: false };
      dimensionAbortRef.current = token;

      const docService = documentServiceRef.current!;
      const engine = layoutEngineRef.current!;
      const BATCH_SIZE = 20;
      let nextPage = 2;

      const runBatch = async () => {
        if (token.aborted || nextPage > numPages) return;

        const endPage = Math.min(numPages, nextPage + BATCH_SIZE - 1);
        const updates: Array<{
          pageIndex: number;
          dimension: { width: number; height: number };
        }> = [];

        for (let p = nextPage; p <= endPage; p++) {
          if (token.aborted) return;
          try {
            const dim = await docService.getPageDimension(p);
            updates.push({ pageIndex: p - 1, dimension: dim });
          } catch {
            // Skip unreadable page metadata
          }
        }

        nextPage = endPage + 1;
        if (token.aborted) return;

        const el = viewportRef.current;
        const currentScrollTop = el?.scrollTop ?? 0;
        const delta = engine.updatePageDimensionsBatch(updates, currentScrollTop);

        if (updates.length > 0) {
          if (el && Math.abs(delta) > 0.5) {
            pendingScrollRef.current = {
              left: el.scrollLeft,
              top: Math.max(0, currentScrollTop + delta),
            };
          }
          setState((prev) => ({
            ...prev,
            totalHeight: engine.getTotalHeight(),
            maxPageWidth: engine.getMaxPageWidth(),
            layoutVersion: prev.layoutVersion + 1,
          }));
        }

        if (nextPage <= numPages && !token.aborted) {
          window.setTimeout(runBatch, 16);
        }
      };

      window.setTimeout(runBatch, 50);
    },
    [viewportRef]
  );

  const loadBytes = useCallback(
    async (bytes: Uint8Array, fileName: string) => {
      dimensionAbortRef.current.aborted = true;
      schedulerRef.current?.clearAll();

      setState((prev) => ({
        ...prev,
        isLoading: true,
        error: null,
      }));

      try {
        const docService = documentServiceRef.current!;
        const engine = layoutEngineRef.current!;
        const docKey = buildPdfProgressKey(fileName, bytes.byteLength);
        const info = await docService.loadFromBytes(bytes, fileName);

        activeDocKeyRef.current = docKey;
        engine.initialize(info.numPages, info.firstPageDimension, 1.0);

        const savedProgress = loadReadingProgress(docKey);
        const el = viewportRef.current;
        const defaultWidthScale = el
          ? clampZoom(
              Math.max(200, el.clientWidth - HORIZONTAL_PADDING * 2) /
                info.firstPageDimension.width
            )
          : 1.0;

        const restoredScale = savedProgress
          ? clampZoom(savedProgress.scale)
          : defaultWidthScale;
        const restoredPage = savedProgress
          ? Math.max(1, Math.min(info.numPages, Math.floor(savedProgress.page)))
          : 1;

        engine.setScale(restoredScale);

        const targetSlot = engine.getSlot(restoredPage - 1);
        const restoredScrollTop =
          restoredPage > 1 && targetSlot ? Math.max(0, targetSlot.top - 16) : 0;

        if (el) {
          pendingScrollRef.current = { left: 0, top: restoredScrollTop };
        }

        setState((prev) => ({
          ...prev,
          isLoading: false,
          error: null,
          title: info.title || fileName,
          numPages: info.numPages,
          currentPage: restoredPage,
          scale: restoredScale,
          fitMode: savedProgress ? 'manual' : 'width',
          outline: info.outline,
          totalHeight: engine.getTotalHeight(),
          maxPageWidth: engine.getMaxPageWidth(),
          layoutVersion: prev.layoutVersion + 1,
        }));

        if (info.numPages > 1) {
          startBackgroundDimensionScan(info.numPages);
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to open PDF document.';
        setState((prev) => ({
          ...prev,
          isLoading: false,
          error: message,
        }));
      }
    },
    [startBackgroundDimensionScan, viewportRef]
  );

  const loadFile = useCallback(
    async (file: File) => {
      const buffer = await file.arrayBuffer();
      await loadBytes(new Uint8Array(buffer), file.name);
    },
    [loadBytes]
  );

  const loadBenchmark = useCallback(
    async (pageCount = 250) => {
      const bytes = generateBenchmarkPdf(pageCount);
      await loadBytes(bytes, `CardifyPDF-${pageCount}-Page-Benchmark.pdf`);
    },
    [loadBytes]
  );

  /**
   * Zooms to `targetScale` while keeping the document point under (pointerX, pointerY)
   * stationary in the viewport.
   */
  const zoomAtPoint = useCallback(
    (targetScale: number, pointerX: number, pointerY: number) => {
      const el = viewportRef.current;
      const engine = layoutEngineRef.current;
      if (!el || !engine || engine.getPageCount() === 0) return;

      const oldScale = engine.getScale();
      const newScale = clampZoom(targetScale);
      if (Math.abs(newScale - oldScale) < 0.0005) return;

      const currentScrollLeft = pendingScrollRef.current?.left ?? el.scrollLeft;
      const currentScrollTop = pendingScrollRef.current?.top ?? el.scrollTop;

      const anchored = engine.computeZoomAnchoredScroll({
        newScale,
        scrollLeft: currentScrollLeft,
        scrollTop: currentScrollTop,
        pointerX,
        pointerY,
        viewportWidth: el.clientWidth,
        horizontalPadding: HORIZONTAL_PADDING,
      });

      engine.setScale(newScale);
      pendingScrollRef.current = {
        left: anchored.scrollLeft,
        top: anchored.scrollTop,
      };

      setState((prev) => ({
        ...prev,
        scale: newScale,
        fitMode: 'manual',
        totalHeight: engine.getTotalHeight(),
        maxPageWidth: engine.getMaxPageWidth(),
        layoutVersion: prev.layoutVersion + 1,
      }));
    },
    [viewportRef]
  );

  const zoomCenter = useCallback(
    (direction: 'in' | 'out' | 'reset') => {
      const el = viewportRef.current;
      const engine = layoutEngineRef.current;
      if (!el || !engine) return;

      const oldScale = engine.getScale();
      const nextScale =
        direction === 'reset' ? 1.0 : stepZoom(oldScale, direction);

      zoomAtPoint(nextScale, el.clientWidth / 2, el.clientHeight / 2);
    },
    [viewportRef, zoomAtPoint]
  );

  const setFitMode = useCallback(
    (mode: FitMode) => {
      const el = viewportRef.current;
      const engine = layoutEngineRef.current;
      if (!el || !engine || engine.getPageCount() === 0) return;

      const nextScale = computeFitScale(mode);
      const currentScrollLeft = pendingScrollRef.current?.left ?? el.scrollLeft;
      const currentScrollTop = pendingScrollRef.current?.top ?? el.scrollTop;
      const anchored = engine.computeZoomAnchoredScroll({
        newScale: nextScale,
        scrollLeft: currentScrollLeft,
        scrollTop: currentScrollTop,
        pointerX: el.clientWidth / 2,
        pointerY: el.clientHeight / 2,
        viewportWidth: el.clientWidth,
        horizontalPadding: HORIZONTAL_PADDING,
      });

      engine.setScale(nextScale);
      pendingScrollRef.current = {
        left: anchored.scrollLeft,
        top: anchored.scrollTop,
      };

      setState((prev) => ({
        ...prev,
        scale: nextScale,
        fitMode: mode,
        totalHeight: engine.getTotalHeight(),
        maxPageWidth: engine.getMaxPageWidth(),
        layoutVersion: prev.layoutVersion + 1,
      }));
    },
    [computeFitScale, viewportRef]
  );

  const jumpToPage = useCallback(
    (pageNumber: number) => {
      const el = viewportRef.current;
      const engine = layoutEngineRef.current;
      if (!el || !engine || engine.getPageCount() === 0) return;

      const clamped = Math.max(1, Math.min(engine.getPageCount(), Math.floor(pageNumber)));
      const slot = engine.getSlot(clamped - 1);
      if (!slot) return;

      el.scrollTop = Math.max(0, slot.top - 16);
      setState((prev) =>
        prev.currentPage === clamped ? prev : { ...prev, currentPage: clamped }
      );
    },
    [viewportRef]
  );

  const updateCurrentPageFromScroll = useCallback((scrollTop: number, viewportHeight: number) => {
    const engine = layoutEngineRef.current;
    if (!engine || engine.getPageCount() === 0) return;

    const page = engine.getCurrentPage(scrollTop, viewportHeight);
    setState((prev) =>
      prev.currentPage === page ? prev : { ...prev, currentPage: page }
    );
  }, []);

  const getVisibleRange = useCallback(
    (scrollTop: number, viewportHeight: number, overscan = 2): VisiblePageRange | null => {
      return layoutEngineRef.current?.getVisibleRange(scrollTop, viewportHeight, overscan) ?? null;
    },
    []
  );

  const getSlot = useCallback((pageIndex: number): PageSlot | undefined => {
    return layoutEngineRef.current?.getSlot(pageIndex);
  }, []);

  const warmUpOcr = useCallback(() => {
    ocrServiceRef.current?.warmUp();
  }, []);

  const captureRegion = useCallback(
    async (
      mode: 'ocr' | 'image',
      contentRect: ContentRect,
      contentWidth: number,
      skipAi = false
    ): Promise<RawPdfCapture | null> => {
      const docService = documentServiceRef.current;
      const engine = layoutEngineRef.current;
      const ocrService = ocrServiceRef.current;
      if (!docService || !engine || !ocrService) return null;

      const captured = await capturePdfRegion({
        documentService: docService,
        layoutEngine: engine,
        contentRect,
        contentWidth,
      });
      if (!captured) return null;

      if (mode === 'image') {
        return {
          mode: 'image',
          pageNumber: captured.primaryPageNumber,
          imageBlob: captured.blob,
        };
      }

      const page = await docService.getPage(captured.primaryPageNumber);
      const hasApiKey = Boolean(getSavedOpenRouterApiKey());

      // If pasting directly into a selected input box (skipAi) or no API key is configured,
      // run local OCR directly. Otherwise grab fast vector text (if any) alongside the image
      // so the AI flashcard converter handles OCR + Q&A in a single fast call.
      let ocrText = '';
      if (skipAi || !hasApiKey) {
        const local = await ocrService.recognizeLocalOnly({
          page,
          scale: engine.getScale(),
          rect: captured.primaryPageLocalRect,
          fallbackImage: captured.blob,
        });
        ocrText = local.text;
      } else {
        ocrText = await ocrService.tryFastVectorText({
          page,
          scale: engine.getScale(),
          rect: captured.primaryPageLocalRect,
        });
      }

      return {
        mode: 'ocr',
        pageNumber: captured.primaryPageNumber,
        imageBlob: captured.blob,
        ocrText,
      };
    },
    []
  );

  return {
    state,
    scheduler: schedulerRef.current,
    loadFile,
    loadBenchmark,
    zoomAtPoint,
    zoomCenter,
    setFitMode,
    jumpToPage,
    updateCurrentPageFromScroll,
    getVisibleRange,
    getSlot,
    flushPendingScroll,
    warmUpOcr,
    captureRegion,
  };
}
