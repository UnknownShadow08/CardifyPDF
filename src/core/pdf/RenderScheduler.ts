import type { RenderTask } from 'pdfjs-dist';
import { LRUCache } from '../cache/LRUCache';
import type { PdfDocumentService } from './PdfDocumentService';
import type { TileRect } from './tileMath';

export const MAX_FULL_PAGE_DIM = 4096;
export const BASE_CAP_DIM = 850;

export interface RenderedPageResult {
  pageNumber: number;
  /** Effective pixel scale = cssScale * dpr */
  pixelScale: number;
  width: number;
  height: number;
  byteSize: number;
  bitmap: ImageBitmap;
  /** Present when this result is a viewport-clipped tile rather than a full page */
  tileRect?: TileRect;
}

interface QueuedJob {
  key: string;
  pageNumber: number;
  cssScale: number;
  dpr: number;
  pixelScale: number;
  priority: number;
  tileRect?: TileRect;
  listeners: Set<(result: RenderedPageResult) => void>;
}

interface ActiveJob {
  job: QueuedJob;
  renderTask: RenderTask;
  cancelled: boolean;
}

const MAX_CONCURRENT_RENDERS = 1;
const DEFAULT_CACHE_CAPACITY = 16;
const MAX_CACHE_BYTES = 96 * 1024 * 1024; // 96 MB hard cap on sharp whole-page bitmaps

/**
 * Coordinates prioritized, cancellable PDF page rendering into GPU-friendly ImageBitmaps.
 *
 * Key design choices for 100+ page speed & low memory:
 * 1. Byte-budgeted LRU cache (96 MB cap) closes evicted ImageBitmaps immediately.
 * 2. Off-screen render tasks are cancelled immediately during fast scrolling.
 * 3. Keeps the most recent bitmap per page so zooming/scrolling never flashes blank.
 */
export class RenderScheduler {
  private readonly documentService: PdfDocumentService;
  private readonly cache: LRUCache<string, RenderedPageResult>;
  /** Dedicated low-res base page cache (~2MB/page) never evicted by heavy sharp tiles */
  private readonly baseCache: LRUCache<number, RenderedPageResult>;
  private readonly queue = new Map<string, QueuedJob>();
  private readonly active = new Map<string, ActiveJob>();
  private cachedBytes = 0;
  private disposed = false;

  constructor(documentService: PdfDocumentService, maxCacheEntries = DEFAULT_CACHE_CAPACITY) {
    this.documentService = documentService;
    this.cache = new LRUCache<string, RenderedPageResult>(maxCacheEntries, (_key, evicted) => {
      this.cachedBytes = Math.max(0, this.cachedBytes - evicted.byteSize);
      evicted.bitmap.close();
    });
    this.baseCache = new LRUCache<number, RenderedPageResult>(36, (_pageNum, evicted) => {
      evicted.bitmap.close();
    });
  }

  static makeKey(pageNumber: number, pixelScale: number, tileRect?: TileRect): string {
    const quantized = Math.round(pixelScale * 100) / 100;
    if (!tileRect) {
      return `${pageNumber}@${quantized}`;
    }
    return `${pageNumber}@${quantized}:tile(${tileRect.x},${tileRect.y},${tileRect.width},${tileRect.height})`;
  }

  /**
   * Returns an exact cached render if available, or the persistent low-res base
   * bitmap for that page so zooming/scrolling never flashes blank white.
   */
  getCached(pageNumber: number, cssScale: number, dpr: number): {
    exact: RenderedPageResult | null;
    fallback: RenderedPageResult | null;
  } {
    const pixelScale = Math.round(cssScale * dpr * 100) / 100;
    const key = RenderScheduler.makeKey(pageNumber, pixelScale);
    const exact = this.cache.get(key) ?? null;
    const base = this.baseCache.get(pageNumber) ?? null;
    const fallback = exact ?? base;
    return { exact, fallback };
  }

  getBaseCached(pageNumber: number): RenderedPageResult | null {
    return this.baseCache.get(pageNumber) ?? null;
  }

  /**
   * Schedules a full-page or viewport-clipped tile render. Returns an unsubscribe function.
   */
  schedule(
    pageNumber: number,
    cssScale: number,
    dpr: number,
    priority: number,
    onComplete: (result: RenderedPageResult) => void,
    tileRect?: TileRect
  ): () => void {
    if (this.disposed) return () => {};

    const pixelScale = Math.round(cssScale * dpr * 100) / 100;
    const key = RenderScheduler.makeKey(pageNumber, pixelScale, tileRect);

    const cached =
      this.cache.get(key) ??
      (tileRect ? undefined : this.baseCache.get(pageNumber)?.pixelScale === pixelScale ? this.baseCache.get(pageNumber) : undefined);
    if (cached) {
      onComplete(cached);
      return () => {};
    }

    const activeJob = this.active.get(key);
    if (activeJob && !activeJob.cancelled) {
      activeJob.job.listeners.add(onComplete);
      return () => {
        activeJob.job.listeners.delete(onComplete);
      };
    }

    let queued = this.queue.get(key);
    if (queued) {
      queued.priority = Math.min(queued.priority, priority);
      queued.listeners.add(onComplete);
    } else {
      queued = {
        key,
        pageNumber,
        cssScale,
        dpr,
        pixelScale,
        priority,
        tileRect,
        listeners: new Set([onComplete]),
      };
      this.queue.set(key, queued);
    }

    this.pumpQueue();

    return () => {
      const q = this.queue.get(key);
      if (q) {
        q.listeners.delete(onComplete);
        if (q.listeners.size === 0) {
          this.queue.delete(key);
        }
      }
      const a = this.active.get(key);
      if (a) {
        a.job.listeners.delete(onComplete);
      }
    };
  }

  /**
   * Cancels queued and in-flight renders outside [startPage, endPage]
   * so fast scrolling doesn't waste worker cycles on pages already scrolled past.
   */
  cancelOutsideRange(startPage: number, endPage: number): void {
    for (const [key, job] of this.queue.entries()) {
      if (job.pageNumber < startPage || job.pageNumber > endPage) {
        this.queue.delete(key);
      }
    }

    for (const activeJob of this.active.values()) {
      const p = activeJob.job.pageNumber;
      if (p < startPage || p > endPage) {
        activeJob.cancelled = true;
        try {
          activeJob.renderTask.cancel();
        } catch {
          // Ignore already-completed tasks
        }
      }
    }
  }

  clearAll(): void {
    this.queue.clear();
    for (const activeJob of this.active.values()) {
      activeJob.cancelled = true;
      try {
        activeJob.renderTask.cancel();
      } catch {
        // Ignore
      }
    }
    this.active.clear();
    this.baseCache.clear();
    this.cache.clear();
  }

  revive(): void {
    this.disposed = false;
  }

  dispose(): void {
    this.disposed = true;
    this.clearAll();
  }

  private pumpQueue(): void {
    if (this.disposed) return;

    while (this.active.size < MAX_CONCURRENT_RENDERS && this.queue.size > 0) {
      // Pick highest priority (lowest numeric priority value)
      let bestJob: QueuedJob | null = null;
      for (const job of this.queue.values()) {
        if (!bestJob || job.priority < bestJob.priority) {
          bestJob = job;
        }
      }
      if (!bestJob) break;

      this.queue.delete(bestJob.key);
      void this.runJob(bestJob);
    }
  }

  private async runJob(job: QueuedJob): Promise<void> {
    if (this.disposed) return;

    try {
      const page = await this.documentService.getPage(job.pageNumber);
      if (this.disposed) return;

      const viewport = page.getViewport({ scale: job.pixelScale });
      const tile = job.tileRect;
      const width = tile
        ? Math.max(1, Math.min(2800, Math.round(tile.width * job.dpr)))
        : Math.max(1, Math.floor(viewport.width));
      const height = tile
        ? Math.max(1, Math.min(2800, Math.round(tile.height * job.dpr)))
        : Math.max(1, Math.floor(viewport.height));

      const useOffscreen = typeof OffscreenCanvas !== 'undefined';
      const canvas: OffscreenCanvas | HTMLCanvasElement = useOffscreen
        ? new OffscreenCanvas(width, height)
        : Object.assign(document.createElement('canvas'), { width, height });

      const ctx = canvas.getContext('2d', { alpha: false }) as
        | CanvasRenderingContext2D
        | OffscreenCanvasRenderingContext2D
        | null;
      if (!ctx) return;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      const renderTransform = tile
        ? [1, 0, 0, 1, -Math.round(tile.x * job.dpr), -Math.round(tile.y * job.dpr)]
        : undefined;

      const renderTask = page.render({
        canvasContext: ctx as unknown as CanvasRenderingContext2D,
        viewport,
        transform: renderTransform,
      });

      const activeEntry: ActiveJob = {
        job,
        renderTask,
        cancelled: false,
      };
      this.active.set(job.key, activeEntry);

      await renderTask.promise;

      if (activeEntry.cancelled || this.disposed) {
        return;
      }

      const bitmap =
        useOffscreen && 'transferToImageBitmap' in canvas
          ? (canvas as OffscreenCanvas).transferToImageBitmap()
          : await createImageBitmap(canvas as HTMLCanvasElement);

      if (activeEntry.cancelled || this.disposed) {
        bitmap.close();
        return;
      }

      const result: RenderedPageResult = {
        pageNumber: job.pageNumber,
        pixelScale: job.pixelScale,
        width,
        height,
        byteSize: width * height * 4,
        bitmap,
        tileRect: tile,
      };

      if (!tile && Math.max(width, height) <= BASE_CAP_DIM + 20) {
        this.baseCache.set(job.pageNumber, result);
      } else {
        this.cachedBytes += result.byteSize;
        this.cache.set(job.key, result);

        // Enforce 64 MB hard byte budget on sharp renders/tiles without touching baseCache
        while (this.cachedBytes > MAX_CACHE_BYTES && this.cache.size > 1) {
          const oldestKey = this.cache.keys().next().value;
          if (oldestKey === undefined || oldestKey === job.key) break;
          this.cache.delete(oldestKey);
        }
      }

      for (const listener of job.listeners) {
        listener(result);
      }
    } catch (err) {
      // RenderingCancelledException is expected during fast scrolling/zooming.
      const isCancelled =
        err instanceof Error && err.name === 'RenderingCancelledException';
      if (!isCancelled) {
        // Non-fatal per-page error; leave slot cleanly unblocked.
        console.warn(`Failed to render page ${job.pageNumber}:`, err);
      }
    } finally {
      this.active.delete(job.key);
      this.pumpQueue();
    }
  }
}
