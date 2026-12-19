import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PageSlot } from '../core/pdf/PageLayoutEngine';
import {
  BASE_CAP_DIM,
  MAX_FULL_PAGE_DIM,
  type RenderScheduler,
  type RenderedPageResult,
} from '../core/pdf/RenderScheduler';
import { computeVisibleTileRect, type TileRect } from '../core/pdf/tileMath';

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
  ({ slot, scale, isVisible, isZooming, isInteracting, viewportRect, scheduler }) => {
    const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const sharpCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const isVisibleRef = useRef(isVisible);
    isVisibleRef.current = isVisible;

    const [hasRendered, setHasRendered] = useState(false);
    const [sharpTile, setSharpTile] = useState<TileRect | null>(null);
    const sharpTileRef = useRef<TileRect | null>(null);
    sharpTileRef.current = sharpTile;
    const [hasSharpFull, setHasSharpFull] = useState(false);

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const fullW = Math.max(1, Math.round(slot.width * dpr));
    const fullH = Math.max(1, Math.round(slot.height * dpr));
    const needsTiling = Math.max(fullW, fullH) > MAX_FULL_PAGE_DIM;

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

    // 2. Sharp Overlay Canvas: renders full-page HiDPI (normal zoom) or visible tile (deep zoom)
    //    only after interaction settles, sitting cleanly on top of the persistent base canvas.
    useEffect(() => {
      if (isInteracting) {
        if (isZooming && sharpTileRef.current) {
          setSharpTile(null);
        }
        return;
      }

      const drawSharp = (result: RenderedPageResult, tile: TileRect | null) => {
        if (result.bitmap.width === 0 || result.bitmap.height === 0) return;
        setSharpTile((prev) => {
          if (prev === null && tile === null) return prev;
          if (
            prev &&
            tile &&
            prev.x === tile.x &&
            prev.y === tile.y &&
            prev.width === tile.width &&
            prev.height === tile.height
          ) {
            return prev;
          }
          return tile;
        });
        setHasSharpFull((prev) => {
          const next = tile === null;
          return prev === next ? prev : next;
        });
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

      if (needsTiling) {
        setHasSharpFull((prev) => (prev ? false : prev));
        if (!isVisible) {
          setSharpTile((prev) => (prev === null ? prev : null));
          return;
        }

        const pageLeft = Math.max(0, (viewportRect.contentWidth - slot.width) / 2);
        const tileRect = computeVisibleTileRect({
          pageLeft,
          pageTop: slot.top,
          pageWidth: slot.width,
          pageHeight: slot.height,
          scrollLeft: viewportRect.scrollLeft,
          scrollTop: viewportRect.scrollTop,
          viewportWidth: viewportRect.width,
          viewportHeight: viewportRect.height,
          margin: 180,
        });

        if (!tileRect) return;

        return scheduler.schedule(
          slot.pageNumber,
          scale,
          dpr,
          0,
          (result) => drawSharp(result, tileRect),
          tileRect
        );
      }

      // Normal zoom: render full-page HiDPI onto sharp overlay
      const { exact } = scheduler.getCached(slot.pageNumber, scale, dpr);
      if (exact) {
        drawSharp(exact, null);
        return;
      }

      const priority = isVisibleRef.current ? 0 : 1;
      return scheduler.schedule(
        slot.pageNumber,
        scale,
        dpr,
        priority,
        (result) => drawSharp(result, null)
      );
    }, [
      needsTiling,
      isVisible,
      isInteracting,
      isZooming,
      slot.pageNumber,
      slot.top,
      slot.width,
      slot.height,
      scale,
      dpr,
      viewportRect.scrollLeft,
      viewportRect.scrollTop,
      viewportRect.width,
      viewportRect.height,
      viewportRect.contentWidth,
      scheduler,
    ]);

    const showSharpOverlay =
      (needsTiling && sharpTile && !isZooming) || (!needsTiling && hasSharpFull);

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
        {showSharpOverlay && (
          <canvas
            ref={sharpCanvasRef}
            style={
              sharpTile
                ? {
                    position: 'absolute',
                    left: `${sharpTile.x}px`,
                    top: `${sharpTile.y}px`,
                    width: `${sharpTile.width}px`,
                    height: `${sharpTile.height}px`,
                    pointerEvents: 'none',
                  }
                : {
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    pointerEvents: 'none',
                  }
            }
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
