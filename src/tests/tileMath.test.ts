import { describe, expect, it } from 'vitest';
import { computeVisibleTileRect } from '../core/pdf/tileMath';

describe('computeVisibleTileRect', () => {
  it('clips a zoomed-in page to the visible viewport plus margin', () => {
    const rect = computeVisibleTileRect({
      pageLeft: 32,
      pageTop: 24,
      pageWidth: 3000,
      pageHeight: 4000,
      scrollLeft: 1000,
      scrollTop: 1500,
      viewportWidth: 1200,
      viewportHeight: 800,
      margin: 180,
    });

    // visLeft = 1000 - 180 - 32 = 788
    // visTop = 1500 - 180 - 24 = 1296
    // visRight = 1000 + 1200 + 180 - 32 = 2348 -> width = 2348 - 788 = 1560
    // visBottom = 1500 + 800 + 180 - 24 = 2456 -> height = 2456 - 1296 = 1160
    expect(rect).toEqual({
      x: 788,
      y: 1296,
      width: 1560,
      height: 1160,
    });
  });

  it('clamps to page bounds and returns null when completely offscreen', () => {
    const clamped = computeVisibleTileRect({
      pageLeft: 0,
      pageTop: 0,
      pageWidth: 1000,
      pageHeight: 1000,
      scrollLeft: 0,
      scrollTop: 0,
      viewportWidth: 1200,
      viewportHeight: 1200,
      margin: 200,
    });
    expect(clamped).toEqual({ x: 0, y: 0, width: 1000, height: 1000 });

    const offscreen = computeVisibleTileRect({
      pageLeft: 0,
      pageTop: 5000,
      pageWidth: 1000,
      pageHeight: 1000,
      scrollLeft: 0,
      scrollTop: 0,
      viewportWidth: 1200,
      viewportHeight: 800,
      margin: 180,
    });
    expect(offscreen).toBeNull();
  });
});
