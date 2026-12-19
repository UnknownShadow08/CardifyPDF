export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 5.0;
export const ZOOM_PRESETS = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0, 3.0, 4.0] as const;

/**
 * Clamps a zoom scale factor to safe rendering bounds.
 */
export function clampZoom(scale: number): number {
  if (!Number.isFinite(scale)) return 1.0;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));
}

/**
 * Computes the next zoom scale from a wheel/trackpad pinch delta.
 * Uses exponential scaling so zoom speed feels uniform at both 50% and 300%.
 */
export function computeWheelZoomScale(
  currentScale: number,
  deltaY: number,
  isTrackpadPinch: boolean
): number {
  // Trackpad pinch gestures typically emit small deltaY values; mouse wheels emit ~100 per notch.
  const sensitivity = isTrackpadPinch ? 0.008 : 0.0022;
  const clampedDelta = Math.max(-180, Math.min(180, deltaY));
  const factor = Math.exp(-clampedDelta * sensitivity);
  return clampZoom(currentScale * factor);
}

export interface AnchoredScrollParams {
  oldScale: number;
  newScale: number;
  scrollLeft: number;
  scrollTop: number;
  /** Mouse X relative to the scroll viewport's left edge. */
  pointerX: number;
  /** Mouse Y relative to the scroll viewport's top edge. */
  pointerY: number;
  viewportWidth: number;
  /** Unscaled max page width (at scale = 1.0). */
  maxPageWidth: number;
  /** Horizontal padding inside the scroll content. */
  horizontalPadding: number;
}

/**
 * Computes the new (scrollLeft, scrollTop) after zooming so that the exact
 * document coordinate beneath the mouse pointer remains stationary.
 */
export function computeAnchoredScroll(params: AnchoredScrollParams): {
  scrollLeft: number;
  scrollTop: number;
} {
  const {
    oldScale,
    newScale,
    scrollLeft,
    scrollTop,
    pointerX,
    pointerY,
    viewportWidth,
    maxPageWidth,
    horizontalPadding,
  } = params;

  if (oldScale <= 0 || newScale <= 0 || oldScale === newScale) {
    return { scrollLeft, scrollTop };
  }

  const ratio = newScale / oldScale;

  // Vertical coordinate is always top-aligned in the scroll container.
  const newScrollTop = Math.max(0, (scrollTop + pointerY) * ratio - pointerY);

  // Horizontal coordinate must account for centering when content is narrower than viewport.
  const oldContentWidth = maxPageWidth * oldScale + horizontalPadding * 2;
  const newContentWidth = maxPageWidth * newScale + horizontalPadding * 2;

  const oldCenterOffset = Math.max(0, (viewportWidth - oldContentWidth) / 2);
  const newCenterOffset = Math.max(0, (viewportWidth - newContentWidth) / 2);

  const docX = scrollLeft + pointerX - oldCenterOffset;
  const newScrollLeft = Math.max(0, docX * ratio + newCenterOffset - pointerX);

  return {
    scrollLeft: newScrollLeft,
    scrollTop: newScrollTop,
  };
}

/**
 * Steps to the next discrete zoom preset above or below the current scale.
 */
export function stepZoom(currentScale: number, direction: 'in' | 'out'): number {
  const epsilon = 0.01;
  if (direction === 'in') {
    const next = ZOOM_PRESETS.find((preset) => preset > currentScale + epsilon);
    return clampZoom(next ?? currentScale * 1.25);
  }
  const prev = [...ZOOM_PRESETS].reverse().find((preset) => preset < currentScale - epsilon);
  return clampZoom(prev ?? currentScale / 1.25);
}
