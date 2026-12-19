import { describe, expect, it } from 'vitest';
import {
  clampZoom,
  computeAnchoredScroll,
  computeWheelZoomScale,
  MAX_ZOOM,
  MIN_ZOOM,
  stepZoom,
} from '../core/zoom/zoomMath';

describe('zoomMath', () => {
  it('clamps zoom within [MIN_ZOOM, MAX_ZOOM]', () => {
    expect(clampZoom(0.01)).toBe(MIN_ZOOM);
    expect(clampZoom(12)).toBe(MAX_ZOOM);
    expect(clampZoom(Number.NaN)).toBe(1.0);
  });

  it('keeps document point under mouse pointer stationary when zooming', () => {
    // Suppose page width is 600, horizontalPadding is 32, viewportWidth is 1200.
    // At oldScale = 1.0: contentWidth = 664, centerOffset = (1200 - 664) / 2 = 268.
    // Point at pointerX = 568 corresponds to docX = 0 + 568 - 268 = 300 (center of page).
    // At newScale = 2.0: newContentWidth = 1264, newCenterOffset = 0.
    // docX * 2 = 600. To keep it under pointerX = 568, scrollLeft must be 600 - 568 = 32.
    const result = computeAnchoredScroll({
      oldScale: 1.0,
      newScale: 2.0,
      scrollLeft: 0,
      scrollTop: 100,
      pointerX: 568,
      pointerY: 200,
      viewportWidth: 1200,
      maxPageWidth: 600,
      horizontalPadding: 32,
    });

    expect(result.scrollLeft).toBeCloseTo(32, 5);
    // (100 + 200) * 2 - 200 = 400
    expect(result.scrollTop).toBeCloseTo(400, 5);
  });

  it('increases scale on negative wheel deltaY and decreases on positive deltaY', () => {
    expect(computeWheelZoomScale(1.0, -100, false)).toBeGreaterThan(1.0);
    expect(computeWheelZoomScale(1.0, 100, false)).toBeLessThan(1.0);
  });

  it('steps cleanly through zoom presets', () => {
    expect(stepZoom(1.0, 'in')).toBe(1.25);
    expect(stepZoom(1.0, 'out')).toBe(0.75);
  });
});
