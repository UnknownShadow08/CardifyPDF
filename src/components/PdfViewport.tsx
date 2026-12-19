import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PageSlot, VisiblePageRange } from '../core/pdf/PageLayoutEngine';
import type { ContentRect } from '../core/pdf/RegionCaptureService';
import type { RenderScheduler } from '../core/pdf/RenderScheduler';
import { computeWheelZoomScale } from '../core/zoom/zoomMath';
import { HORIZONTAL_PADDING, type CaptureMode } from '../state/usePdfViewer';
import { PdfPageSlot, type ViewportRect } from './PdfPageSlot';

interface PdfViewportProps {
  viewportRef: React.RefObject<HTMLDivElement | null>;
  numPages: number;
  scale: number;
  totalHeight: number;
  maxPageWidth: number;
  layoutVersion: number;
  captureMode: CaptureMode;
  scheduler: RenderScheduler;
  getVisibleRange: (
    scrollTop: number,
    viewportHeight: number,
    overscan?: number
  ) => VisiblePageRange | null;
  getSlot: (pageIndex: number) => PageSlot | undefined;
  flushPendingScroll: () => void;
  onScrollPositionChange: (scrollTop: number, viewportHeight: number) => void;
  onZoomAtPoint: (targetScale: number, pointerX: number, pointerY: number) => void;
  onCaptureSelection: (contentRect: ContentRect, contentWidth: number) => void;
  onCancelCaptureMode: () => void;
}

const OVERSCAN_PAGES = 2;

export const PdfViewport: React.FC<PdfViewportProps> = ({
  viewportRef,
  numPages,
  scale,
  totalHeight,
  maxPageWidth,
  layoutVersion,
  captureMode,
  scheduler,
  getVisibleRange,
  getSlot,
  flushPendingScroll,
  onScrollPositionChange,
  onZoomAtPoint,
  onCaptureSelection,
  onCancelCaptureMode,
}) => {
  const [range, setRange] = useState<VisiblePageRange>({ startIndex: 0, endIndex: 0 });
  const [coreRange, setCoreRange] = useState<VisiblePageRange>({ startIndex: 0, endIndex: 0 });
  const [isZooming, setIsZooming] = useState(false);
  const [isMoving, setIsMoving] = useState(false);
  const [isDraggingSelection, setIsDraggingSelection] = useState(false);
  const [selectionBox, setSelectionBox] = useState<ContentRect | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const pinchStateRef = useRef<{
    initialDistance: number;
    initialScale: number;
    anchorX: number;
    anchorY: number;
  } | null>(null);
  const [viewportRect, setViewportRect] = useState<ViewportRect>({
    scrollLeft: 0,
    scrollTop: 0,
    width: 0,
    height: 0,
    contentWidth: 0,
  });

  const rafRef = useRef<number | null>(null);
  const zoomRafRef = useRef<number | null>(null);
  const zoomSettleTimerRef = useRef<number | null>(null);
  const moveSettleTimerRef = useRef<number | null>(null);
  const scaleRef = useRef(scale);
  const targetZoomRef = useRef<{
    targetScale: number;
    pointerX: number;
    pointerY: number;
  } | null>(null);

  if (!targetZoomRef.current) {
    scaleRef.current = scale;
  } else {
    scaleRef.current = scale;
  }

  const panStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const [isPanning, setIsPanning] = useState(false);

  const recomputeVisibleRange = useCallback(() => {
    const el = viewportRef.current;
    if (!el || numPages === 0) return;

    const scrollLeft = el.scrollLeft;
    const scrollTop = el.scrollTop;
    const viewportWidth = el.clientWidth;
    const viewportHeight = el.clientHeight;
    const contentWidth = Math.max(
      viewportWidth,
      maxPageWidth * scaleRef.current + HORIZONTAL_PADDING * 2
    );

    setViewportRect((prev) =>
      prev.scrollLeft === scrollLeft &&
      prev.scrollTop === scrollTop &&
      prev.width === viewportWidth &&
      prev.height === viewportHeight &&
      prev.contentWidth === contentWidth
        ? prev
        : {
            scrollLeft,
            scrollTop,
            width: viewportWidth,
            height: viewportHeight,
            contentWidth,
          }
    );

    const visible = getVisibleRange(scrollTop, viewportHeight, 0);
    const withOverscan = getVisibleRange(scrollTop, viewportHeight, OVERSCAN_PAGES);

    if (visible) {
      setCoreRange((prev) =>
        prev.startIndex === visible.startIndex && prev.endIndex === visible.endIndex
          ? prev
          : visible
      );
    }

    if (withOverscan) {
      setRange((prev) =>
        prev.startIndex === withOverscan.startIndex && prev.endIndex === withOverscan.endIndex
          ? prev
          : withOverscan
      );
      scheduler.cancelOutsideRange(
        withOverscan.startIndex + 1,
        withOverscan.endIndex + 1
      );
    }

    onScrollPositionChange(scrollTop, viewportHeight);
  }, [getVisibleRange, numPages, onScrollPositionChange, scheduler, viewportRef]);

  // Flush pending zoom/anchor scroll BEFORE computing visible range so both update in the same paint frame.
  useLayoutEffect(() => {
    flushPendingScroll();
    recomputeVisibleRange();
  }, [flushPendingScroll, recomputeVisibleRange, scale, layoutVersion, numPages]);

  // Recompute on container resize.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const observer = new ResizeObserver(() => {
      recomputeVisibleRange();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [recomputeVisibleRange, viewportRef]);

  // Native non-passive wheel listener for buttery-smooth cursor-anchored Ctrl+Wheel / Trackpad Pinch zoom.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const scheduleZoomSettle = () => {
      if (zoomSettleTimerRef.current !== null) {
        window.clearTimeout(zoomSettleTimerRef.current);
      }
      // Wait 280ms after the last pinch/wheel event so two-finger trackpad zooming
      // finishes completely before sharp HiDPI re-rasterization runs once.
      zoomSettleTimerRef.current = window.setTimeout(() => {
        setIsZooming(false);
        zoomSettleTimerRef.current = null;
      }, 280);
    };

    const stepSmoothZoom = () => {
      const target = targetZoomRef.current;
      if (!target) {
        zoomRafRef.current = null;
        return;
      }

      const current = scaleRef.current;
      const diff = target.targetScale - current;

      if (Math.abs(diff) < 0.0015) {
        scaleRef.current = target.targetScale;
        onZoomAtPoint(target.targetScale, target.pointerX, target.pointerY);
        targetZoomRef.current = null;
        zoomRafRef.current = null;
        scheduleZoomSettle();
        return;
      }

      // Smooth exponential interpolation (60/120fps)
      const next = current + diff * 0.35;
      scaleRef.current = next;
      onZoomAtPoint(next, target.pointerX, target.pointerY);
      scheduleZoomSettle();
      zoomRafRef.current = window.requestAnimationFrame(stepSmoothZoom);
    };

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();

      const rect = el.getBoundingClientRect();
      const pointerX = e.clientX - rect.left;
      const pointerY = e.clientY - rect.top;

      // Trackpad pinch emits ctrlKey with small deltaY and deltaMode === 0
      const isTrackpadPinch = e.deltaMode === 0 && Math.abs(e.deltaY) < 40;
      const baseScale = targetZoomRef.current?.targetScale ?? scaleRef.current;
      const nextTarget = computeWheelZoomScale(baseScale, e.deltaY, isTrackpadPinch);

      setIsZooming(true);
      // Cancel any in-flight/queued renders immediately so GPU zoom runs uncontended
      scheduler.cancelOutsideRange(0, -1);

      if (isTrackpadPinch) {
        // Trackpad already emits 60/120Hz events: apply directly for 1:1 finger tracking
        targetZoomRef.current = null;
        if (zoomRafRef.current !== null) {
          window.cancelAnimationFrame(zoomRafRef.current);
          zoomRafRef.current = null;
        }
        scaleRef.current = nextTarget;
        onZoomAtPoint(nextTarget, pointerX, pointerY);
        scheduleZoomSettle();
      } else {
        // Mouse wheel emits discrete notches: smoothly interpolate via rAF
        targetZoomRef.current = {
          targetScale: nextTarget,
          pointerX,
          pointerY,
        };
        if (zoomRafRef.current === null) {
          zoomRafRef.current = window.requestAnimationFrame(stepSmoothZoom);
        }
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
      if (zoomRafRef.current !== null) {
        window.cancelAnimationFrame(zoomRafRef.current);
      }
      if (zoomSettleTimerRef.current !== null) {
        window.clearTimeout(zoomSettleTimerRef.current);
      }
    };
  }, [onZoomAtPoint, viewportRef]);

  const markMoving = useCallback(() => {
    setIsMoving(true);
    if (moveSettleTimerRef.current !== null) {
      window.clearTimeout(moveSettleTimerRef.current);
    }
    moveSettleTimerRef.current = window.setTimeout(() => {
      setIsMoving(false);
      moveSettleTimerRef.current = null;
    }, 120);
  }, []);

  useEffect(() => {
    return () => {
      if (moveSettleTimerRef.current !== null) {
        window.clearTimeout(moveSettleTimerRef.current);
      }
    };
  }, []);

  const handleScroll = () => {
    markMoving();
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      recomputeVisibleRange();
    });
  };

  useEffect(() => {
    if (captureMode === 'none') {
      setSelectionBox(null);
      setIsDraggingSelection(false);
      dragStartRef.current = null;
    }
  }, [captureMode]);

  const contentMinWidth = maxPageWidth * scale + HORIZONTAL_PADDING * 2;
  const effectiveContentWidth = Math.max(viewportRect.width, contentMinWidth);

  const confirmSelection = useCallback(() => {
    if (!selectionBox || selectionBox.width < 6 || selectionBox.height < 6) return;
    const box = selectionBox;
    setSelectionBox(null);
    dragStartRef.current = null;
    onCaptureSelection(box, effectiveContentWidth);
  }, [selectionBox, effectiveContentWidth, onCaptureSelection]);

  useEffect(() => {
    if (captureMode === 'none') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (isTyping) return;

      if (e.key === 'Enter' && selectionBox && selectionBox.width >= 6 && selectionBox.height >= 6) {
        e.preventDefault();
        confirmSelection();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (selectionBox) {
          setSelectionBox(null);
          dragStartRef.current = null;
        } else {
          onCancelCaptureMode();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [captureMode, selectionBox, confirmSelection, onCancelCaptureMode]);

  // Drag-to-select (when captureMode is active) OR Drag-to-pan (when zoomed in / middle-click / Alt+drag).
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = viewportRef.current;
    if (!el) return;

    if (captureMode !== 'none' && e.button === 0 && !e.altKey) {
      if ((e.target as HTMLElement | null)?.closest('[data-selection-action="true"]')) {
        return;
      }
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const contentX = el.scrollLeft + (e.clientX - rect.left);
      const contentY = el.scrollTop + (e.clientY - rect.top);
      dragStartRef.current = { x: contentX, y: contentY };
      setIsDraggingSelection(true);
      setSelectionBox({ x: contentX, y: contentY, width: 0, height: 0 });
      return;
    }

    const canLeftPan = e.button === 0 && el.scrollWidth > el.clientWidth;
    if (e.button === 1 || (e.button === 0 && e.altKey) || canLeftPan) {
      e.preventDefault();
      panStateRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
      };
      setIsPanning(true);
      markMoving();
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = viewportRef.current;
    if (!el) return;

    if (dragStartRef.current && captureMode !== 'none') {
      const rect = el.getBoundingClientRect();
      const currentX = el.scrollLeft + (e.clientX - rect.left);
      const currentY = el.scrollTop + (e.clientY - rect.top);
      const start = dragStartRef.current;
      setSelectionBox({
        x: Math.min(start.x, currentX),
        y: Math.min(start.y, currentY),
        width: Math.abs(currentX - start.x),
        height: Math.abs(currentY - start.y),
      });
      return;
    }

    const pan = panStateRef.current;
    if (!pan?.active) return;
    markMoving();
    el.scrollLeft = pan.scrollLeft - (e.clientX - pan.startX);
    el.scrollTop = pan.scrollTop - (e.clientY - pan.startY);
  };

  const stopPanning = useCallback(() => {
    if (dragStartRef.current) {
      dragStartRef.current = null;
      setIsDraggingSelection(false);
    }
    if (panStateRef.current?.active) {
      panStateRef.current = null;
      setIsPanning(false);
    }
  }, []);

  useEffect(() => {
    if (!isDraggingSelection) return;
    const onWindowMouseUp = () => stopPanning();
    window.addEventListener('mouseup', onWindowMouseUp);
    return () => window.removeEventListener('mouseup', onWindowMouseUp);
  }, [isDraggingSelection, stopPanning]);

  // Touch pinch-to-zoom (2 fingers) and single-finger selection dragging for phones/tablets
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const getTouchDistance = (t1: Touch, t2: Touch) =>
      Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    const onTouchStart = (e: TouchEvent) => {
      // Never intercept taps on the selection Enter/Cancel buttons or mode exit pill
      if ((e.target as HTMLElement | null)?.closest('[data-selection-action="true"]')) {
        return;
      }

      if (e.touches.length === 2) {
        e.preventDefault();
        const t1 = e.touches[0]!;
        const t2 = e.touches[1]!;
        const dist = getTouchDistance(t1, t2);
        if (dist > 0) {
          const rect = el.getBoundingClientRect();
          pinchStateRef.current = {
            initialDistance: dist,
            initialScale: scaleRef.current,
            // Lock the zoom anchor to the initial two-finger midpoint to prevent jitter bouncing
            anchorX: (t1.clientX + t2.clientX) / 2 - rect.left,
            anchorY: (t1.clientY + t2.clientY) / 2 - rect.top,
          };
          setIsZooming(true);
          scheduler.cancelOutsideRange(0, -1);
        }
        return;
      }

      if (e.touches.length === 1 && captureMode !== 'none') {
        const t = e.touches[0]!;
        const rect = el.getBoundingClientRect();
        const contentX = el.scrollLeft + (t.clientX - rect.left);
        const contentY = el.scrollTop + (t.clientY - rect.top);
        dragStartRef.current = { x: contentX, y: contentY };
        setIsDraggingSelection(true);
        setSelectionBox({ x: contentX, y: contentY, width: 0, height: 0 });
        return;
      }

      // Double-tap to zoom in/out at the tapped spot for touch users
      if (e.touches.length === 1 && captureMode === 'none') {
        const t = e.touches[0]!;
        const now = Date.now();
        const prev = lastTapRef.current;
        if (
          prev &&
          now - prev.time < 300 &&
          Math.hypot(t.clientX - prev.x, t.clientY - prev.y) < 30
        ) {
          lastTapRef.current = null;
          const rect = el.getBoundingClientRect();
          const pointerX = t.clientX - rect.left;
          const pointerY = t.clientY - rect.top;
          const targetScale = scaleRef.current < 1.6 ? 2.0 : 1.0;
          onZoomAtPoint(targetScale, pointerX, pointerY);
        } else {
          lastTapRef.current = { time: now, x: t.clientX, y: t.clientY };
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStateRef.current) {
        e.preventDefault();
        const t1 = e.touches[0]!;
        const t2 = e.touches[1]!;
        const dist = getTouchDistance(t1, t2);
        const { initialScale, initialDistance, anchorX, anchorY } = pinchStateRef.current;
        const nextScale = initialScale * (dist / initialDistance);

        // Deadzone prevents micro-jitter between fingers from causing layout bounce
        if (Math.abs(nextScale - scaleRef.current) > 0.008) {
          scaleRef.current = nextScale;
          onZoomAtPoint(nextScale, anchorX, anchorY);
        }

        if (zoomSettleTimerRef.current !== null) {
          window.clearTimeout(zoomSettleTimerRef.current);
        }
        zoomSettleTimerRef.current = window.setTimeout(() => {
          setIsZooming(false);
          zoomSettleTimerRef.current = null;
        }, 280);
        return;
      }

      if (e.touches.length === 1 && dragStartRef.current && captureMode !== 'none') {
        e.preventDefault();
        const t = e.touches[0]!;
        const rect = el.getBoundingClientRect();
        const currentX = el.scrollLeft + (t.clientX - rect.left);
        const currentY = el.scrollTop + (t.clientY - rect.top);
        const start = dragStartRef.current;
        setSelectionBox({
          x: Math.min(start.x, currentX),
          y: Math.min(start.y, currentY),
          width: Math.abs(currentX - start.x),
          height: Math.abs(currentY - start.y),
        });
      }
    };

    const onTouchEnd = () => {
      if (pinchStateRef.current && !zoomSettleTimerRef.current) {
        setIsZooming(false);
      }
      pinchStateRef.current = null;
      if (dragStartRef.current) {
        dragStartRef.current = null;
        setIsDraggingSelection(false);
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [captureMode, onZoomAtPoint, scheduler, viewportRef]);
  const isInteracting = isZooming || isMoving || isPanning;
  const canDragPan =
    viewportRect.width > 0 && contentMinWidth > viewportRect.width;

  const visibleSlots: Array<{ slot: PageSlot; isCoreVisible: boolean }> = [];
  if (numPages > 0) {
    for (let i = range.startIndex; i <= range.endIndex; i++) {
      const slot = getSlot(i);
      if (slot) {
        visibleSlots.push({
          slot,
          isCoreVisible: i >= coreRange.startIndex && i <= coreRange.endIndex,
        });
      }
    }
  }

  return (
    <div
      ref={viewportRef}
      onScroll={handleScroll}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={stopPanning}
      onMouseLeave={stopPanning}
      style={{
        touchAction: captureMode !== 'none' ? 'none' : 'pan-x pan-y',
      }}
      className={`flex-1 overflow-auto relative pdf-scroll-container bg-[var(--color-bg)] ${
        captureMode !== 'none'
          ? 'cursor-crosshair select-none'
          : isPanning
          ? 'cursor-grabbing select-none'
          : canDragPan
          ? 'cursor-grab'
          : ''
      }`}
    >
      <div
        style={{
          position: 'relative',
          height: `${totalHeight}px`,
          minWidth: `${contentMinWidth}px`,
          width: '100%',
        }}
      >
        {visibleSlots.map(({ slot, isCoreVisible }) => (
          <PdfPageSlot
            key={slot.pageNumber}
            slot={slot}
            scale={scale}
            isVisible={isCoreVisible}
            isZooming={isZooming}
            isInteracting={isInteracting}
            viewportRect={viewportRect}
            scheduler={scheduler}
          />
        ))}

        {selectionBox && (selectionBox.width > 2 || selectionBox.height > 2) && (
          <div
            style={{
              position: 'absolute',
              left: `${selectionBox.x}px`,
              top: `${selectionBox.y}px`,
              width: `${selectionBox.width}px`,
              height: `${selectionBox.height}px`,
              pointerEvents: 'none',
            }}
            className={`z-30 border-2 ${
              captureMode === 'ocr'
                ? 'border-teal-500 bg-teal-500/15'
                : 'border-orange-500 bg-orange-500/15'
            }`}
          >
            {selectionBox.width >= 6 && selectionBox.height >= 6 && !isDraggingSelection && (
              <div
                data-selection-action="true"
                onMouseDown={(e) => e.stopPropagation()}
                onTouchStart={(e) => e.stopPropagation()}
                style={{ pointerEvents: 'auto' }}
                className="absolute -bottom-14 right-0 flex items-center gap-2 z-40"
              >
                <button
                  type="button"
                  data-selection-action="true"
                  aria-label="Clear selection"
                  onMouseDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectionBox(null);
                    dragStartRef.current = null;
                    setIsDraggingSelection(false);
                  }}
                  className="min-h-[44px] min-w-[44px] px-3 rounded-lg bg-slate-800/90 hover:bg-slate-900 text-white text-sm font-semibold shadow-lg cursor-pointer active:scale-95 transition-transform"
                >
                  ×
                </button>
                <button
                  type="button"
                  data-selection-action="true"
                  aria-label={
                    captureMode === 'ocr'
                      ? 'Confirm selection and run OCR'
                      : 'Confirm selection and crop image'
                  }
                  onMouseDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    confirmSelection();
                  }}
                  className={`min-h-[44px] inline-flex items-center gap-1.5 whitespace-nowrap px-5 py-2.5 rounded-lg text-sm font-bold text-white shadow-lg cursor-pointer transition-transform active:scale-95 ${
                    captureMode === 'ocr'
                      ? 'bg-teal-600 hover:bg-teal-700'
                      : 'bg-orange-600 hover:bg-orange-700'
                  }`}
                >
                  <span>Enter ↵</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating touch-friendly mode banner so touch users can exit OCR/Crop without Esc */}
      {captureMode !== 'none' && (
        <div
          data-selection-action="true"
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-900/90 text-white text-xs font-medium shadow-xl backdrop-blur-sm max-w-[92vw]"
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              captureMode === 'ocr' ? 'bg-teal-400' : 'bg-orange-400'
            }`}
          />
          <span className="truncate">
            {captureMode === 'ocr' ? 'OCR Mode' : 'Crop Mode'} · Drag to select
          </span>
          <button
            type="button"
            data-selection-action="true"
            aria-label="Exit selection mode"
            onClick={(e) => {
              e.stopPropagation();
              onCancelCaptureMode();
            }}
            className="ml-1 min-h-[28px] px-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
};
