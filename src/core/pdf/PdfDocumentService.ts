import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { LRUCache } from '../cache/LRUCache';
import type { PageDimension } from './PageLayoutEngine';

// Use the legacy worker bundle so older iOS Safari / iPadOS (< 17.4) gets built-in
// Promise.withResolvers and modern JS polyfills inside the Web Worker.
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

export interface OutlineNode {
  title: string;
  pageNumber: number | null;
  children: OutlineNode[];
}

export interface LoadedPdfInfo {
  numPages: number;
  title: string;
  firstPageDimension: PageDimension;
  outline: OutlineNode[];
}

/**
 * Wraps pdfjs-dist document loading, page access, and outline extraction.
 * Isolated from React so it can be reused or swapped independently.
 */
export class PdfDocumentService {
  private doc: PDFDocumentProxy | null = null;
  private pageCache = new LRUCache<number, Promise<PDFPageProxy>>(6, (_pageNum, pending) => {
    void pending.then((page) => page.cleanup()).catch(() => {});
  });

  async loadFromBytes(data: Uint8Array, fallbackTitle = 'Document.pdf'): Promise<LoadedPdfInfo> {
    await this.destroy();

    const loadingTask = pdfjsLib.getDocument({
      data,
      // Disable autoFetch/range streaming overhead for local buffers; keep worker fast.
      cMapPacked: true,
    });

    const doc = await loadingTask.promise;
    this.doc = doc;

    const firstPage = await this.getPage(1);
    const viewport = firstPage.getViewport({ scale: 1.0 });

    const [metadata, outline] = await Promise.all([
      doc.getMetadata().catch(() => null),
      this.extractOutline(doc),
    ]);

    const infoObj = metadata?.info as Record<string, unknown> | undefined;
    const rawTitle = typeof infoObj?.Title === 'string' ? infoObj.Title.trim() : '';

    return {
      numPages: doc.numPages,
      title: rawTitle || fallbackTitle,
      firstPageDimension: {
        width: viewport.width,
        height: viewport.height,
      },
      outline,
    };
  }

  getDocument(): PDFDocumentProxy | null {
    return this.doc;
  }

  async getPage(pageNumber: number): Promise<PDFPageProxy> {
    if (!this.doc) {
      throw new Error('No PDF document is currently loaded.');
    }
    let pending = this.pageCache.get(pageNumber);
    if (!pending) {
      pending = this.doc.getPage(pageNumber);
      this.pageCache.set(pageNumber, pending);
    }
    return pending;
  }

  async getPageDimension(pageNumber: number): Promise<PageDimension> {
    if (!this.doc) {
      throw new Error('No PDF document is currently loaded.');
    }
    const page = await this.doc.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1.0 });
    const dim = { width: viewport.width, height: viewport.height };
    // Release parsed page resources immediately after reading dimensions
    page.cleanup();
    return dim;
  }

  async destroy(): Promise<void> {
    this.pageCache.clear();
    if (this.doc) {
      const current = this.doc;
      this.doc = null;
      await current.destroy();
    }
  }

  private async extractOutline(doc: PDFDocumentProxy): Promise<OutlineNode[]> {
    try {
      const rawOutline = await doc.getOutline();
      if (!rawOutline || rawOutline.length === 0) return [];
      return this.resolveOutlineNodes(doc, rawOutline);
    } catch {
      return [];
    }
  }

  private async resolveOutlineNodes(
    doc: PDFDocumentProxy,
    nodes: Awaited<ReturnType<PDFDocumentProxy['getOutline']>>
  ): Promise<OutlineNode[]> {
    if (!nodes) return [];
    const result: OutlineNode[] = [];

    for (const item of nodes) {
      let pageNumber: number | null = null;
      try {
        if (typeof item.dest === 'string') {
          const dest = await doc.getDestination(item.dest);
          if (dest && dest[0]) {
            const idx = await doc.getPageIndex(dest[0]);
            pageNumber = idx + 1;
          }
        } else if (Array.isArray(item.dest) && item.dest[0]) {
          const idx = await doc.getPageIndex(item.dest[0]);
          pageNumber = idx + 1;
        }
      } catch {
        pageNumber = null;
      }

      const children =
        item.items && item.items.length > 0
          ? await this.resolveOutlineNodes(doc, item.items)
          : [];

      result.push({
        title: item.title || 'Untitled section',
        pageNumber,
        children,
      });
    }

    return result;
  }
}
