import type { CropRect } from '@/lib/mrz/crop-rect';

/** 100% is fit-to-preview. Wheel and buttons step by this factor, up to 500%. */
export const MRZ_ZOOM_MIN = 1;
export const MRZ_ZOOM_MAX = 5;
export const MRZ_ZOOM_STEP = 1.2;

/**
 * OCR likes an MRZ strip about this wide. Wider natural crops are scaled down.
 * Narrower crops are scaled up only when the factor stays within {@link MRZ_OCR_MAX_UPSCALE}.
 */
export const MRZ_OCR_MIN_WIDTH = 1600;
export const MRZ_OCR_MAX_WIDTH = 2400;
export const MRZ_OCR_MAX_UPSCALE = 2;

export type CropHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw' | 'move';

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return MRZ_ZOOM_MIN;
  const rounded = Math.round(zoom * 10000) / 10000;
  return Math.min(MRZ_ZOOM_MAX, Math.max(MRZ_ZOOM_MIN, rounded));
}

/** `direction` +1 zooms in, −1 zooms out. */
export function nextZoom(zoom: number, direction: 1 | -1): number {
  const factor = direction > 0 ? MRZ_ZOOM_STEP : 1 / MRZ_ZOOM_STEP;
  return clampZoom(clampZoom(zoom) * factor);
}

export function zoomPercent(zoom: number): number {
  return Math.round(clampZoom(zoom) * 100);
}

/**
 * Largest size that fits in the viewport without upscaling past 1:1.
 * 100% zoom uses this size; higher zoom multiplies it.
 */
export function fitContainSize(
  natural: { width: number; height: number },
  viewport: { width: number; height: number },
): { width: number; height: number; scale: number } {
  if (
    !(natural.width > 0) ||
    !(natural.height > 0) ||
    !(viewport.width > 0) ||
    !(viewport.height > 0)
  ) {
    return { width: 0, height: 0, scale: 1 };
  }
  const scale = Math.min(viewport.width / natural.width, viewport.height / natural.height, 1);
  return {
    scale,
    width: natural.width * scale,
    height: natural.height * scale,
  };
}

export function layoutSize(
  fit: { width: number; height: number },
  zoom: number,
): { width: number; height: number } {
  const z = clampZoom(zoom);
  return { width: fit.width * z, height: fit.height * z };
}

/**
 * Layout pixels (the image element's border box, after zoom) → natural pixels.
 * Scroll is not an input: crop x/y are relative to the image, and
 * `getBoundingClientRect` already includes the scroll offset.
 */
export function layoutToNaturalScale(
  natural: { width: number; height: number },
  layout: { width: number; height: number },
): { scaleX: number; scaleY: number } {
  return {
    scaleX: layout.width > 0 ? natural.width / layout.width : 1,
    scaleY: layout.height > 0 ? natural.height / layout.height : 1,
  };
}

export function naturalCropFromLayout(
  crop: CropRect,
  natural: { width: number; height: number },
  layout: { width: number; height: number },
): CropRect & { scaleX: number; scaleY: number } {
  const { scaleX, scaleY } = layoutToNaturalScale(natural, layout);
  return {
    x: crop.x * scaleX,
    y: crop.y * scaleY,
    w: crop.w * scaleX,
    h: crop.h * scaleY,
    angleDeg: crop.angleDeg,
    scaleX,
    scaleY,
  };
}

/**
 * Map a viewport click to image layout pixels.
 * `client*` and `viewport*` are the same coordinate space (CSS pixels).
 * `scroll*` is the preview scroller. `imageOffset*` is the image origin inside the scrolled content.
 */
export function imagePointFromViewport(input: {
  clientX: number;
  clientY: number;
  viewportLeft: number;
  viewportTop: number;
  scrollLeft: number;
  scrollTop: number;
  imageOffsetX?: number;
  imageOffsetY?: number;
}): { x: number; y: number } {
  return {
    x: input.clientX - input.viewportLeft + input.scrollLeft - (input.imageOffsetX ?? 0),
    y: input.clientY - input.viewportTop + input.scrollTop - (input.imageOffsetY ?? 0),
  };
}

/** Keep the image point under the cursor (or viewport center) fixed across a zoom change. */
export function scrollToKeepPoint(input: {
  prevZoom: number;
  nextZoom: number;
  cursorX: number;
  cursorY: number;
  scrollLeft: number;
  scrollTop: number;
  viewportWidth: number;
  viewportHeight: number;
  fitWidth: number;
  fitHeight: number;
}): { scrollLeft: number; scrollTop: number } {
  const prev = clampZoom(input.prevZoom);
  const next = clampZoom(input.nextZoom);
  if (!(prev > 0)) return { scrollLeft: 0, scrollTop: 0 };
  const ratio = next / prev;
  const imageX = input.scrollLeft + input.cursorX;
  const imageY = input.scrollTop + input.cursorY;
  const maxLeft = Math.max(0, input.fitWidth * next - input.viewportWidth);
  const maxTop = Math.max(0, input.fitHeight * next - input.viewportHeight);
  return {
    scrollLeft: clampRange(imageX * ratio - input.cursorX, 0, maxLeft),
    scrollTop: clampRange(imageY * ratio - input.cursorY, 0, maxTop),
  };
}

/** Crop is stored in layout pixels, so a zoom change scales the box with the image. */
export function scaleCropForZoom(crop: CropRect, prevZoom: number, nextZoom: number): CropRect {
  const prev = clampZoom(prevZoom);
  const next = clampZoom(nextZoom);
  if (!(prev > 0) || prev === next) return crop;
  const ratio = next / prev;
  return {
    ...crop,
    x: crop.x * ratio,
    y: crop.y * ratio,
    w: crop.w * ratio,
    h: crop.h * ratio,
  };
}

export function resizeCrop(start: CropRect, dx: number, dy: number, handle: CropHandle): CropRect {
  if (handle === 'move') {
    return { ...start, x: start.x + dx, y: start.y + dy };
  }
  let x = start.x;
  let y = start.y;
  let w = start.w;
  let h = start.h;
  if (handle.includes('e')) w = start.w + dx;
  if (handle.includes('s')) h = start.h + dy;
  if (handle.includes('w')) {
    x = start.x + dx;
    w = start.w - dx;
  }
  if (handle.includes('n')) {
    y = start.y + dy;
    h = start.h - dy;
  }
  if (w < 0) {
    x += w;
    w = -w;
  }
  if (h < 0) {
    y += h;
    h = -h;
  }
  return { ...start, x, y, w, h };
}

export function clampCropToImage(
  crop: CropRect,
  bounds: { width: number; height: number },
): CropRect {
  let w = Math.max(0, Math.min(crop.w, bounds.width));
  let h = Math.max(0, Math.min(crop.h, bounds.height));
  let x = crop.x;
  let y = crop.y;
  if (x < 0) x = 0;
  if (y < 0) y = 0;
  if (x + w > bounds.width) x = Math.max(0, bounds.width - w);
  if (y + h > bounds.height) y = Math.max(0, bounds.height - h);
  return { ...crop, x, y, w, h };
}

/** Target bitmap size for the MRZ strip. Never invents pixels beyond {@link MRZ_OCR_MAX_UPSCALE}. */
export function mrzOcrTargetSize(
  width: number,
  height: number,
): { width: number; height: number; scale: number } {
  if (!(width > 0) || !(height > 0)) return { width: 1, height: 1, scale: 1 };
  let scale = 1;
  if (width > MRZ_OCR_MAX_WIDTH) scale = MRZ_OCR_MAX_WIDTH / width;
  else if (width < MRZ_OCR_MIN_WIDTH) {
    const up = MRZ_OCR_MIN_WIDTH / width;
    if (up <= MRZ_OCR_MAX_UPSCALE) scale = up;
  }
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    scale,
  };
}

function clampRange(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}
