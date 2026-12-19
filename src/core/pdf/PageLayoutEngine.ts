export interface PageDimension {
  /** Unscaled width in CSS pixels at scale = 1.0 */
  width: number;
  /** Unscaled height in CSS pixels at scale = 1.0 */
  height: number;
}

export interface PageSlot {
  /** 1-based page number */
  pageNumber: number;
  /** Scaled top offset in px within the virtual scroll container */
  top: number;
  /** Scaled width in px */
  width: number;
  /** Scaled height in px */
  height: number;
}

export interface VisiblePageRange {
  /** 0-based inclusive start index */
  startIndex: number;
  /** 0-based inclusive end index */
  endIndex: number;
}

export interface LayoutConfig {
  pageGap: number;
  paddingTop: number;
  paddingBottom: number;
}

const DEFAULT_LAYOUT_CONFIG: LayoutConfig = {
  pageGap: 16,
  paddingTop: 24,
  paddingBottom: 40,
};

/**
 * Pure layout calculator for virtualized multi-page PDF documents.
 * Supports O(log N) visible-range queries and jump-free scroll compensation
 * when individual page dimensions are refined lazily.
 */
export class PageLayoutEngine {
  private dimensions: PageDimension[] = [];
  private slots: PageSlot[] = [];
  private scale = 1.0;
  private totalHeight = 0;
  private maxPageWidth = 0;
  private readonly config: LayoutConfig;

  constructor(config: Partial<LayoutConfig> = {}) {
    this.config = { ...DEFAULT_LAYOUT_CONFIG, ...config };
  }

  /**
   * Initializes layout for `pageCount` pages using an initial dimension
   * (typically page 1's viewport) so the scrollbar is immediately accurate.
   */
  initialize(pageCount: number, defaultDimension: PageDimension, scale = 1.0): void {
    this.dimensions = Array.from({ length: pageCount }, () => ({
      width: defaultDimension.width,
      height: defaultDimension.height,
    }));
    this.scale = scale;
    this.recompute();
  }

  setScale(scale: number): void {
    if (scale === this.scale) return;
    this.scale = scale;
    this.recompute();
  }

  getScale(): number {
    return this.scale;
  }

  getPageCount(): number {
    return this.dimensions.length;
  }

  getTotalHeight(): number {
    return this.totalHeight;
  }

  getMaxPageWidth(): number {
    return this.maxPageWidth;
  }

  getSlot(pageIndex: number): PageSlot | undefined {
    return this.slots[pageIndex];
  }

  getSlots(): readonly PageSlot[] {
    return this.slots;
  }

  /**
   * Updates a single page's unscaled dimension and recomputes layout.
   * Returns the vertical scroll delta to apply if the page lies above `currentScrollTop`
   * so that the user's current reading position never jumps.
   */
  updatePageDimension(
    pageIndex: number,
    dimension: PageDimension,
    currentScrollTop: number
  ): number {
    const existing = this.dimensions[pageIndex];
    if (!existing) return 0;

    if (
      Math.abs(existing.width - dimension.width) < 0.01 &&
      Math.abs(existing.height - dimension.height) < 0.01
    ) {
      return 0;
    }

    const oldSlot = this.slots[pageIndex];
    const oldBottom = oldSlot ? oldSlot.top + oldSlot.height : 0;

    this.dimensions[pageIndex] = {
      width: dimension.width,
      height: dimension.height,
    };
    this.recompute();

    const newSlot = this.slots[pageIndex];
    if (!oldSlot || !newSlot) return 0;

    // Only compensate if the page is above the current viewport top.
    if (oldBottom <= currentScrollTop) {
      return newSlot.height - oldSlot.height;
    }
    return 0;
  }

  /**
   * Updates a batch of page dimensions at once (more efficient than calling
   * updatePageDimension in a loop) and returns total scrollTop compensation.
   */
  updatePageDimensionsBatch(
    updates: Array<{ pageIndex: number; dimension: PageDimension }>,
    currentScrollTop: number
  ): number {
    if (updates.length === 0) return 0;

    let changed = false;
    let deltaAboveViewport = 0;

    for (const { pageIndex, dimension } of updates) {
      const existing = this.dimensions[pageIndex];
      const oldSlot = this.slots[pageIndex];
      if (!existing || !oldSlot) continue;

      if (
        Math.abs(existing.width - dimension.width) < 0.01 &&
        Math.abs(existing.height - dimension.height) < 0.01
      ) {
        continue;
      }

      changed = true;
      const newScaledHeight = dimension.height * this.scale;
      if (oldSlot.top + oldSlot.height <= currentScrollTop) {
        deltaAboveViewport += newScaledHeight - oldSlot.height;
      }

      this.dimensions[pageIndex] = {
        width: dimension.width,
        height: dimension.height,
      };
    }

    if (changed) {
      this.recompute();
    }

    return deltaAboveViewport;
  }

  /**
   * Binary-searches for the visible page range [startIndex, endIndex]
   * expanded by `overscanPages` on both ends.
   */
  getVisibleRange(
    scrollTop: number,
    viewportHeight: number,
    overscanPages = 2
  ): VisiblePageRange | null {
    const count = this.slots.length;
    if (count === 0) return null;

    const viewTop = Math.max(0, scrollTop);
    const viewBottom = viewTop + Math.max(1, viewportHeight);

    // Binary search for first page whose bottom > viewTop
    let low = 0;
    let high = count - 1;
    let firstVisible = count - 1;

    while (low <= high) {
      const mid = (low + high) >>> 1;
      const slot = this.slots[mid]!;
      if (slot.top + slot.height > viewTop) {
        firstVisible = mid;
        high = mid - 1;
      } else {
        low = mid + 1;
      }
    }

    // Binary search for last page whose top < viewBottom
    low = firstVisible;
    high = count - 1;
    let lastVisible = firstVisible;

    while (low <= high) {
      const mid = (low + high) >>> 1;
      const slot = this.slots[mid]!;
      if (slot.top < viewBottom) {
        lastVisible = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    return {
      startIndex: Math.max(0, firstVisible - overscanPages),
      endIndex: Math.min(count - 1, lastVisible + overscanPages),
    };
  }

  /**
   * Returns the 1-based page number currently closest to the vertical center of the viewport.
   */
  getCurrentPage(scrollTop: number, viewportHeight: number): number {
    const count = this.slots.length;
    if (count === 0) return 1;

    const centerY = scrollTop + viewportHeight * 0.4;
    let low = 0;
    let high = count - 1;
    let best = 0;

    while (low <= high) {
      const mid = (low + high) >>> 1;
      const slot = this.slots[mid]!;
      if (slot.top <= centerY) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    return best + 1;
  }

  /**
   * Finds the page index closest to `contentY` (scrollTop + pointerY) using binary search.
   */
  getPageIndexAtY(contentY: number): number {
    const count = this.slots.length;
    if (count === 0) return 0;

    let low = 0;
    let high = count - 1;
    let best = 0;

    while (low <= high) {
      const mid = (low + high) >>> 1;
      const slot = this.slots[mid]!;
      if (slot.top <= contentY) {
        best = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    return best;
  }

  /**
   * Computes exact (scrollLeft, scrollTop) for a target `newScale` so the exact
   * document point under (pointerX, pointerY) stays stationary, accounting for
   * fixed page gaps and horizontal centering.
   */
  computeZoomAnchoredScroll(params: {
    newScale: number;
    scrollLeft: number;
    scrollTop: number;
    pointerX: number;
    pointerY: number;
    viewportWidth: number;
    horizontalPadding: number;
  }): { scrollLeft: number; scrollTop: number } {
    const {
      newScale,
      scrollLeft,
      scrollTop,
      pointerX,
      pointerY,
      viewportWidth,
      horizontalPadding,
    } = params;

    if (this.slots.length === 0 || this.scale <= 0 || newScale <= 0) {
      return { scrollLeft, scrollTop };
    }

    const oldContentY = scrollTop + pointerY;
    const pageIndex = this.getPageIndexAtY(oldContentY);
    const oldSlot = this.slots[pageIndex]!;

    // Fractional vertical offset within the anchored page (clamped softly if in a gap)
    const normY = oldSlot.height > 0 ? (oldContentY - oldSlot.top) / oldSlot.height : 0;

    // Horizontal offset relative to the anchored page's left edge
    const oldContentWidth = Math.max(
      viewportWidth,
      this.maxPageWidth * this.scale + horizontalPadding * 2
    );
    const oldPageLeft = (oldContentWidth - oldSlot.width) / 2;
    const oldContentX = scrollLeft + pointerX;
    const normX = oldSlot.width > 0 ? (oldContentX - oldPageLeft) / oldSlot.width : 0.5;

    // Temporarily compute new slot geometry at newScale
    const ratio = newScale / this.scale;
    const newSlotWidth = oldSlot.width * ratio;
    const newSlotHeight = oldSlot.height * ratio;

    // Exact new top of pageIndex: paddingTop + sum_{i < pageIndex}(height_i * newScale + pageGap)
    let newSlotTop = this.config.paddingTop;
    for (let i = 0; i < pageIndex; i++) {
      newSlotTop += this.dimensions[i]!.height * newScale + this.config.pageGap;
    }

    const newContentY = newSlotTop + normY * newSlotHeight;
    const newContentWidth = Math.max(
      viewportWidth,
      this.maxPageWidth * newScale + horizontalPadding * 2
    );
    const newPageLeft = (newContentWidth - newSlotWidth) / 2;
    const newContentX = newPageLeft + normX * newSlotWidth;

    return {
      scrollLeft: Math.max(0, newContentX - pointerX),
      scrollTop: Math.max(0, newContentY - pointerY),
    };
  }

  private recompute(): void {
    let y = this.config.paddingTop;
    let maxW = 0;
    const nextSlots: PageSlot[] = new Array(this.dimensions.length);

    for (let i = 0; i < this.dimensions.length; i++) {
      const dim = this.dimensions[i]!;
      if (dim.width > maxW) maxW = dim.width;

      const width = dim.width * this.scale;
      const height = dim.height * this.scale;

      nextSlots[i] = {
        pageNumber: i + 1,
        top: y,
        width,
        height,
      };

      y += height + (i < this.dimensions.length - 1 ? this.config.pageGap : 0);
    }

    this.slots = nextSlots;
    this.maxPageWidth = maxW;
    this.totalHeight = this.dimensions.length > 0 ? y + this.config.paddingBottom : 0;
  }
}
