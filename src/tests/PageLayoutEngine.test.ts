import { describe, expect, it } from 'vitest';
import { PageLayoutEngine } from '../core/pdf/PageLayoutEngine';

describe('PageLayoutEngine', () => {
  it('computes visible range in O(log N) for 500 pages', () => {
    const engine = new PageLayoutEngine({
      pageGap: 16,
      paddingTop: 24,
      paddingBottom: 48,
    });

    engine.initialize(500, { width: 600, height: 800 }, 1.0);

    // Total height = 24 + 500*800 + 499*16 + 48 = 408056
    expect(engine.getTotalHeight()).toBe(408056);

    const range = engine.getVisibleRange(0, 900, 1);
    expect(range).toEqual({ startIndex: 0, endIndex: 2 });

    // Scroll to around page 250 (index 249): top = 24 + 249 * 816 = 203208
    const midRange = engine.getVisibleRange(203208, 800, 2);
    expect(midRange).toEqual({ startIndex: 247, endIndex: 251 });
    expect(engine.getCurrentPage(203208, 800)).toBe(250);
  });

  it('returns scrollTop delta when a page above viewport changes height', () => {
    const engine = new PageLayoutEngine({
      pageGap: 10,
      paddingTop: 0,
      paddingBottom: 0,
    });
    engine.initialize(5, { width: 600, height: 800 }, 1.0);

    // Scroll to page 3 (top = 2 * 810 = 1620)
    const deltaAbove = engine.updatePageDimension(0, { width: 600, height: 1000 }, 1620);
    expect(deltaAbove).toBe(200);

    // Updating a page below the viewport top returns 0 delta
    const deltaBelow = engine.updatePageDimension(4, { width: 600, height: 1000 }, 1620);
    expect(deltaBelow).toBe(0);
  });

  it('anchors zoom to exact page-relative coordinates even at page 100 with fixed gaps', () => {
    const engine = new PageLayoutEngine({
      pageGap: 16,
      paddingTop: 24,
      paddingBottom: 48,
    });
    engine.initialize(200, { width: 600, height: 800 }, 1.0);

    // Page 100 (index 99) top at scale 1.0 = 24 + 99 * (800 + 16) = 80808
    const slot100Before = engine.getSlot(99)!;
    expect(slot100Before.top).toBe(80808);

    // Mouse is at pointerY = 200 over the middle of page 100 (normY = 0.5 -> contentY = 80808 + 400 = 81208)
    const scrollTopBefore = 81208 - 200; // 81008
    const pointerX = 600; // center of 1200px viewport
    const pointerY = 200;

    const anchored = engine.computeZoomAnchoredScroll({
      newScale: 2.0,
      scrollLeft: 0,
      scrollTop: scrollTopBefore,
      pointerX,
      pointerY,
      viewportWidth: 1200,
      horizontalPadding: 32,
    });

    // At scale 2.0, page 100 top = 24 + 99 * (1600 + 16) = 160008, height = 1600
    // Midpoint (normY = 0.5) = 160008 + 800 = 160808.
    // Subtract pointerY = 200 -> exact scrollTop = 160608 (zero drift from the 99 fixed gaps!).
    expect(anchored.scrollTop).toBeCloseTo(160608, 5);
  });
});
