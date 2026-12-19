import { createWorker, type Worker as TesseractWorker } from 'tesseract.js';
import type { PDFPageProxy } from 'pdfjs-dist';
import type { TileRect } from '../pdf/tileMath';
import { preprocessImageForOcr } from './imagePreprocess';
import { extractTextFromPdfRect } from './pdfTextExtractor';

export type OcrSource = 'pdf-vector' | 'tesseract-ocr';

export interface OcrResult {
  text: string;
  source: OcrSource;
  durationMs: number;
}

const IDLE_UNLOAD_MS = 120_000;

/**
 * Lightweight local OCR service:
 * 1. Sub-5ms PDF vector text extraction when complete (no math/image gaps).
 * 2. Watermark-stripped preprocessing + Tesseract.js worker (auto-unloads when idle).
 */
export class OcrService {
  private tesseractPromise: Promise<TesseractWorker> | null = null;
  private idleTimer: number | null = null;

  private resetIdleTimer(): void {
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
    }
    this.idleTimer = window.setTimeout(() => {
      this.idleTimer = null;
      void this.unloadTesseract();
    }, IDLE_UNLOAD_MS);
  }

  private async unloadTesseract(): Promise<void> {
    if (this.tesseractPromise) {
      const pending = this.tesseractPromise;
      this.tesseractPromise = null;
      try {
        const worker = await pending;
        await worker.terminate();
      } catch {
        // Ignore
      }
    }
  }

  warmUp(): void {
    // Lightweight: Tesseract loads on demand and unloads after 2 minutes of inactivity.
  }

  private warmUpTesseract(): void {
    if (!this.tesseractPromise) {
      this.tesseractPromise = createWorker('eng').catch((err) => {
        this.tesseractPromise = null;
        throw err;
      });
    }
  }

  async recognizeLocalOnly(params: {
    page: PDFPageProxy;
    scale: number;
    rect: TileRect;
    fallbackImage: Blob;
  }): Promise<OcrResult> {
    const start = performance.now();

    let partialVectorText = '';
    try {
      const vectorResult = await extractTextFromPdfRect(
        params.page,
        params.scale,
        params.rect
      );
      if (vectorResult.isComplete) {
        return {
          text: vectorResult.text,
          source: 'pdf-vector',
          durationMs: Math.max(1, Math.round(performance.now() - start)),
        };
      }
      partialVectorText = vectorResult.text;
    } catch {
      // Fall through to Tesseract
    }

    this.resetIdleTimer();
    this.warmUpTesseract();
    const cleanedBlob = await preprocessImageForOcr(params.fallbackImage);
    const tesseract = await this.tesseractPromise!;
    const { data } = await tesseract.recognize(cleanedBlob);
    const ocrText = data.text.trim();

    return {
      text: ocrText || partialVectorText,
      source: 'tesseract-ocr',
      durationMs: Math.max(1, Math.round(performance.now() - start)),
    };
  }

  async tryFastVectorText(params: {
    page: PDFPageProxy;
    scale: number;
    rect: TileRect;
  }): Promise<string> {
    try {
      const result = await extractTextFromPdfRect(params.page, params.scale, params.rect);
      return result.text;
    } catch {
      return '';
    }
  }

  async dispose(): Promise<void> {
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    await this.unloadTesseract();
  }
}
