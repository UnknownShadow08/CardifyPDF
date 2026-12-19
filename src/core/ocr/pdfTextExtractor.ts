import * as pdfjsLib from 'pdfjs-dist';
import type { PDFPageProxy } from 'pdfjs-dist';
import type { TileRect } from '../pdf/tileMath';

interface PositionedTextChunk {
  str: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  height: number;
}

export interface PdfVectorExtractionResult {
  text: string;
  /**
   * False when large vertical gaps or isolated punctuation suggest embedded
   * math images/graphics that getTextContent() could not read.
   */
  isComplete: boolean;
}

/**
 * Extracts embedded PDF vector text intersecting `rect` (in page-local CSS coordinates
 * at `scale`). Detects missing math/image regions so callers can fall back to visual OCR.
 */
export async function extractTextFromPdfRect(
  page: PDFPageProxy,
  scale: number,
  rect: TileRect
): Promise<PdfVectorExtractionResult> {
  const viewport = page.getViewport({ scale });
  const textContent = await page.getTextContent();

  const selLeft = rect.x;
  const selTop = rect.y;
  const selRight = rect.x + rect.width;
  const selBottom = rect.y + rect.height;

  const chunks: PositionedTextChunk[] = [];

  for (const rawItem of textContent.items) {
    if (!('str' in rawItem) || !rawItem.str.trim()) continue;

    const tx = pdfjsLib.Util.transform(viewport.transform, rawItem.transform);
    const itemLeft = tx[4] ?? 0;
    const baselineY = tx[5] ?? 0;
    const itemHeight = Math.hypot(tx[2] ?? 0, tx[3] ?? 0) || rawItem.height * scale || 12;
    const itemWidth = rawItem.width * scale;

    const itemTop = baselineY - itemHeight * 0.85;
    const itemBottom = baselineY + itemHeight * 0.2;
    const itemRight = itemLeft + itemWidth;

    const intersects =
      itemRight >= selLeft &&
      itemLeft <= selRight &&
      itemBottom >= selTop &&
      itemTop <= selBottom;

    if (intersects) {
      chunks.push({
        str: rawItem.str,
        left: itemLeft,
        top: itemTop,
        right: itemRight,
        bottom: itemBottom,
        height: itemHeight,
      });
    }
  }

  if (chunks.length === 0) {
    return { text: '', isComplete: false };
  }

  // Sort top-to-bottom, then left-to-right.
  chunks.sort((a, b) => {
    const lineThreshold = Math.min(a.height, b.height) * 0.45;
    if (Math.abs(a.top - b.top) <= lineThreshold) {
      return a.left - b.left;
    }
    return a.top - b.top;
  });

  const lines: string[] = [];
  let currentLine = '';
  let lastChunk: PositionedTextChunk | null = null;
  let hasSuspiciousGap = false;
  let isolatedPunctuationLines = 0;

  for (const chunk of chunks) {
    if (!lastChunk) {
      currentLine = chunk.str;
      lastChunk = chunk;
      continue;
    }

    const lineThreshold = Math.min(lastChunk.height, chunk.height) * 0.45;
    const sameLine = Math.abs(chunk.top - lastChunk.top) <= lineThreshold;

    if (sameLine) {
      const gap = chunk.left - lastChunk.right;
      const spaceThreshold = Math.min(lastChunk.height, chunk.height) * 0.2;
      if (gap > spaceThreshold && !currentLine.endsWith(' ') && !chunk.str.startsWith(' ')) {
        currentLine += ' ';
      }
      currentLine += chunk.str;
    } else {
      const trimmed = currentLine.trim();
      if (/^[.,;:×=+\-•]+$/.test(trimmed)) {
        isolatedPunctuationLines++;
      }
      const verticalGap = chunk.top - lastChunk.bottom;
      if (verticalGap > Math.max(lastChunk.height, chunk.height) * 2.2) {
        hasSuspiciousGap = true;
      }
      lines.push(currentLine.trimEnd());
      currentLine = chunk.str;
    }

    lastChunk = chunk;
  }

  if (currentLine.length > 0) {
    const trimmed = currentLine.trim();
    if (/^[.,;:×=+\-•]+$/.test(trimmed)) {
      isolatedPunctuationLines++;
    }
    lines.push(currentLine.trimEnd());
  }

  const text = lines.join('\n').trim();
  const isComplete = !hasSuspiciousGap && isolatedPunctuationLines === 0 && text.length > 0;

  return { text, isComplete };
}
