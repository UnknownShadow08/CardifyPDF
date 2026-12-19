export interface TileRect {
  /** Left offset within the page in CSS pixels */
  x: number;
  /** Top offset within the page in CSS pixels */
  y: number;
  /** Width of the tile in CSS pixels */
  width: number;
  /** Height of the tile in CSS pixels */
  height: number;
}

export interface ComputeTileRectParams {
  pageLeft: number;
  pageTop: number;
  pageWidth: number;
  pageHeight: number;
  scrollLeft: number;
  scrollTop: number;
  viewportWidth: number;
  viewportHeight: number;
  /** Extra margin around the visible region in CSS pixels */
  margin?: number;
}

/**
 * Computes the visible sub-rectangle of a page in page-local CSS coordinates,
 * expanded by `margin` and clamped to [0, pageWidth] x [0, pageHeight].
 * Returns null if the page does not intersect the expanded viewport.
 */
export function computeVisibleTileRect(params: ComputeTileRectParams): TileRect | null {
  const {
    pageLeft,
    pageTop,
    pageWidth,
    pageHeight,
    scrollLeft,
    scrollTop,
    viewportWidth,
    viewportHeight,
    margin = 180,
  } = params;

  if (pageWidth <= 0 || pageHeight <= 0 || viewportWidth <= 0 || viewportHeight <= 0) {
    return null;
  }

  const visLeft = scrollLeft - margin - pageLeft;
  const visTop = scrollTop - margin - pageTop;
  const visRight = scrollLeft + viewportWidth + margin - pageLeft;
  const visBottom = scrollTop + viewportHeight + margin - pageTop;

  const x = Math.max(0, Math.floor(visLeft));
  const y = Math.max(0, Math.floor(visTop));
  const right = Math.min(pageWidth, Math.ceil(visRight));
  const bottom = Math.min(pageHeight, Math.ceil(visBottom));

  const width = right - x;
  const height = bottom - y;

  if (width <= 0 || height <= 0) {
    return null;
  }

  return { x, y, width, height };
}
