import type { PageLayoutEngine, PageSlot } from './PageLayoutEngine';
import type { PdfDocumentService } from './PdfDocumentService';
import type { TileRect } from './tileMath';

export interface ContentRect {
  /** X coordinate in scroll-content space (scrollLeft + viewportOffsetX) */
  x: number;
  /** Y coordinate in scroll-content space (scrollTop + viewportOffsetY) */
  y: number;
  width: number;
  height: number;
}

export interface CapturedRegion {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
  primaryPageNumber: number;
  primaryPageLocalRect: TileRect;
}

/**
 * Crops any arbitrary rectangle in PDF scroll-content space at crisp HiDPI resolution
 * directly from the PDF document (supporting selections at any zoom level).
 */
export async function capturePdfRegion(params: {
  documentService: PdfDocumentService;
  layoutEngine: PageLayoutEngine;
  contentRect: ContentRect;
  contentWidth: number;
}): Promise<CapturedRegion | null> {
  const { documentService, layoutEngine, contentRect, contentWidth } = params;
  if (contentRect.width < 4 || contentRect.height < 4) return null;

  const scale = layoutEngine.getScale();
  const range = layoutEngine.getVisibleRange(
    contentRect.y,
    contentRect.height,
    1
  );
  if (!range) return null;

  // Capture at high crispness (minimum 2x effective DPR, capped to keep memory bounded)
  const captureDpr = Math.min(2.5, Math.max(2.0, window.devicePixelRatio || 1));
  const outW = Math.max(1, Math.min(2800, Math.round(contentRect.width * captureDpr)));
  const outH = Math.max(1, Math.min(2800, Math.round(contentRect.height * captureDpr)));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);

  let primarySlot: PageSlot | null = null;
  let primaryLocalRect: TileRect | null = null;
  let maxOverlapArea = 0;

  for (let i = range.startIndex; i <= range.endIndex; i++) {
    const slot = layoutEngine.getSlot(i);
    if (!slot) continue;

    const pageLeft = Math.max(0, (contentWidth - slot.width) / 2);
    const overlapLeft = Math.max(contentRect.x, pageLeft);
    const overlapTop = Math.max(contentRect.y, slot.top);
    const overlapRight = Math.min(contentRect.x + contentRect.width, pageLeft + slot.width);
    const overlapBottom = Math.min(contentRect.y + contentRect.height, slot.top + slot.height);

    const overlapW = overlapRight - overlapLeft;
    const overlapH = overlapBottom - overlapTop;
    if (overlapW <= 0 || overlapH <= 0) continue;

    const area = overlapW * overlapH;
    const localRect: TileRect = {
      x: overlapLeft - pageLeft,
      y: overlapTop - slot.top,
      width: overlapW,
      height: overlapH,
    };

    if (area > maxOverlapArea) {
      maxOverlapArea = area;
      primarySlot = slot;
      primaryLocalRect = localRect;
    }

    const page = await documentService.getPage(slot.pageNumber);
    const viewport = page.getViewport({ scale: scale * captureDpr });

    const destX = Math.round((overlapLeft - contentRect.x) * captureDpr);
    const destY = Math.round((overlapTop - contentRect.y) * captureDpr);
    const srcX = Math.round(localRect.x * captureDpr);
    const srcY = Math.round(localRect.y * captureDpr);
    const clipW = Math.max(1, Math.round(overlapW * captureDpr));
    const clipH = Math.max(1, Math.round(overlapH * captureDpr));

    ctx.save();
    ctx.beginPath();
    ctx.rect(destX, destY, clipW, clipH);
    ctx.clip();

    await page.render({
      canvasContext: ctx,
      viewport,
      transform: [1, 0, 0, 1, destX - srcX, destY - srcY],
    }).promise;

    ctx.restore();
  }

  if (!primarySlot || !primaryLocalRect) return null;

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Failed to export cropped image.'));
    }, 'image/png');
  });

  return {
    dataUrl,
    blob,
    width: Math.round(contentRect.width),
    height: Math.round(contentRect.height),
    primaryPageNumber: primarySlot.pageNumber,
    primaryPageLocalRect: primaryLocalRect,
  };
}
