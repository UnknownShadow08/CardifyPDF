import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PageSlot } from '../core/pdf/PageLayoutEngine';
import {
  BASE_CAP_DIM,
  MAX_FULL_PAGE_DIM,
  type RenderScheduler,
  type RenderedPageResult,
} from '../core/pdf/RenderScheduler';

export interface ViewportRect {
  scrollLeft: number;
  scrollTop: number;
  width: number;
  height: number;
  contentWidth: number;
}

interface PdfPageSlotProps {
  slot: PageSlot;
  scale: number;
  isVisible: boolean;
  isZooming: boolean;
  isInteracting: boolean;
  viewportRect: ViewportRect;
  scheduler: RenderScheduler;
}

export const PdfPageSlot: React.FC<PdfPageSlotProps> = React.memo(
  ({ slot, scale, isVisible, isInteracting, scheduler }) => {
    const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const sharpCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const isVisibleRef = useRef(isVisible);
    isVisibleRef.current = isVisible;

    const [hasRendered, setHasRendered] = useState(false);
    const [hasSharpFull, setHasSharpFull] = useState(false);

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const fullW = Math.max(1, Math.round(slot.width * dpr));
    const fullH = Math.max(1, Math.round(slot.height * dpr));

    // Unscaled dimensions (rounded to 0.1pt) so floating-point zoom math never re-triggers base render
    const unscaledW = Math.round((slot.width / scale) * 10) / 10;
    const unscaledH = Math.round((slot.height / scale) * 10) / 10;
    const maxUnscaled = Math.max(unscaledW, unscaledH, 1);
    const basePixelScale = Math.round((BASE_CAP_DIM / maxUnscaled) * 100) / 100;

    // 1. Persistent Base Canvas: rendered ONCE per page at ~850px resolution.
    //    Uses useLayoutEffect so cached base bitmaps paint on Frame 1 (zero white flash).
    useLayoutEffect(() => {
      const canvas = baseCanvasRef.current;
      if (!canvas) return;

      const targetW = Math.max(1, Math.round(unscaledW * basePixelScale));
      const targetH = Math.max(1, Math.round(unscaledH * basePixelScale));

      const drawBase = (result: RenderedPageResult) => {
        if (result.bitmap.width === 0 || result.bitmap.height === 0) return;
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(result.bitmap, 0, 0, canvas.width, canvas.height);
        setHasRendered(true);
      };

      const baseCached = scheduler.getBaseCached(slot.pageNumber);
      if (baseCached) {
        drawBase(baseCached);
        return;
      }

      const priority = isVisibleRef.current ? 0 : 1;
      return scheduler.schedule(slot.pageNumber, basePixelScale, 1, priority, drawBase);
    }, [slot.pageNumber, unscaledW, unscaledH, basePixelScale, scheduler]);

    // 2. Sharp Whole-Page Overlay: always caches the ENTIRE current page (capped at MAX_FULL_PAGE_DIM)
    //    so panning across a zoomed-in page stays uniformly sharp without partial-tile seams.
    useEffect(() => {
      if (isInteracting) {
        return;
      }

      const maxDim = Math.max(fullW, fullH, 1);
      const sharpRatio = maxDim > MAX_FULL_PAGE_DIM ? MAX_FULL_PAGE_DIM / maxDim : 1;
      const sharpCssScale = scale * sharpRatio;

      const drawSharp = (result: RenderedPageResult) => {
        if (result.bitmap.width === 0 || result.bitmap.height === 0) return;
        setHasSharpFull((prev) => (prev ? prev : true));
        window.requestAnimationFrame(() => {
          const canvas = sharpCanvasRef.current;
          if (!canvas || result.bitmap.width === 0 || result.bitmap.height === 0) return;
          if (canvas.width !== result.width || canvas.height !== result.height) {
            canvas.width = result.width;
            canvas.height = result.height;
          }
          const ctx = canvas.getContext('2d', { alpha: false });
          if (!ctx) return;
          ctx.drawImage(result.bitmap, 0, 0, canvas.width, canvas.height);
        });
      };

      const { exact } = scheduler.getCached(slot.pageNumber, sharpCssScale, dpr);
      if (exact) {
        drawSharp(exact);
        return;
      }

      const priority = isVisibleRef.current ? 0 : 1;
      return scheduler.schedule(slot.pageNumber, sharpCssScale, dpr, priority, drawSharp);
    }, [isVisible, isInteracting, slot.pageNumber, fullW, fullH, scale, dpr, scheduler]);

    return (
      <div
        data-page-number={slot.pageNumber}
        style={{
          position: 'absolute',
          top: 0,
          left: '50%',
          width: `${slot.width}px`,
          height: `${slot.height}px`,
          transform: `translate3d(-50%, ${slot.top}px, 0)`,
          willChange: 'transform',
        }}
        className="bg-white shadow-[0_2px_10px_rgba(15,23,42,0.10)] dark:shadow-[0_4px_16px_rgba(0,0,0,0.45)] ring-1 ring-slate-900/5 dark:ring-white/10 overflow-hidden"
      >
        <canvas
          ref={baseCanvasRef}
          style={{
            width: '100%',
            height: '100%',
            display: 'block',
          }}
        />
        {hasSharpFull && (
          <canvas
            ref={sharpCanvasRef}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              pointerEvents: 'none',
            }}
          />
        )}
        {!hasRendered && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <span className="text-xs font-medium text-slate-400 tabular-nums">
              Page {slot.pageNumber}
            </span>
          </div>
        )}
      </div>
    );
  }
);

PdfPageSlot.displayName = 'PdfPageSlot';
