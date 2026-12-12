import {
  clampCropToImage,
  clampZoom,
  fitContainSize,
  imagePointFromViewport,
  layoutSize,
  layoutToNaturalScale,
  mrzOcrTargetSize,
  MRZ_OCR_MAX_WIDTH,
  MRZ_OCR_MIN_WIDTH,
  MRZ_ZOOM_MAX,
  naturalCropFromLayout,
  nextZoom,
  resizeCrop,
  scaleCropForZoom,
  scrollToKeepPoint,
  zoomPercent,
} from '@/lib/mrz/preview-geometry';

const scan = { width: 4000, height: 3000 };
const viewport = { width: 640, height: 480 };

describe('mrz preview zoom and natural crop', () => {
  const fit = fitContainSize(scan, viewport);

  it('fits a 4000×3000 scan inside the preview without upscaling', () => {
    expect(fit.scale).toBeCloseTo(0.16);
    expect(fit.width).toBeCloseTo(640);
    expect(fit.height).toBeCloseTo(480);
  });

  it('keeps zoom between fit (100%) and 500%', () => {
    expect(clampZoom(0.2)).toBe(1);
    expect(clampZoom(9)).toBe(MRZ_ZOOM_MAX);
    expect(nextZoom(1, -1)).toBe(1);
    expect(nextZoom(1, 1)).toBeCloseTo(1.2);
    expect(nextZoom(MRZ_ZOOM_MAX, 1)).toBe(MRZ_ZOOM_MAX);
    expect(zoomPercent(1)).toBe(100);
    expect(zoomPercent(1.2)).toBe(120);
    expect(zoomPercent(5)).toBe(500);
  });

  it('maps a preview MRZ box to natural pixels, including after zoom and scroll', () => {
    const atFit = layoutSize(fit, 1);
    const at400 = layoutSize(fit, 4);
    const mrz = { x: 80, y: 400, w: 400, h: 36, angleDeg: 0 };
    const natural = naturalCropFromLayout(mrz, scan, atFit);

    expect(natural.w).toBeCloseTo(2500);
    expect(natural.h).toBeCloseTo(225);
    expect(natural.x).toBeCloseTo(500);
    expect(natural.y).toBeCloseTo(2500);

    const zoomed = scaleCropForZoom(mrz, 1, 4);
    const again = naturalCropFromLayout(zoomed, scan, at400);
    expect(again.x).toBeCloseTo(natural.x);
    expect(again.y).toBeCloseTo(natural.y);
    expect(again.w).toBeCloseTo(natural.w);
    expect(again.h).toBeCloseTo(natural.h);

    const scale = layoutToNaturalScale(scan, at400);
    const scrollLeft = zoomed.x - 40;
    const scrollTop = zoomed.y - 30;
    const hit = imagePointFromViewport({
      clientX: 140,
      clientY: 80,
      viewportLeft: 100,
      viewportTop: 50,
      scrollLeft,
      scrollTop,
    });
    expect(hit.x).toBeCloseTo(zoomed.x);
    expect(hit.y).toBeCloseTo(zoomed.y);
    expect(hit.x * scale.scaleX).toBeCloseTo(natural.x);
    expect(hit.y * scale.scaleY).toBeCloseTo(natural.y);
  });

  it('keeps the cursor point fixed when the wheel zooms', () => {
    const next = scrollToKeepPoint({
      prevZoom: 1,
      nextZoom: 2,
      cursorX: 100,
      cursorY: 80,
      scrollLeft: 0,
      scrollTop: 0,
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
      fitWidth: fit.width,
      fitHeight: fit.height,
    });
    expect(next.scrollLeft).toBeCloseTo(100);
    expect(next.scrollTop).toBeCloseTo(80);
    expect(next.scrollLeft + 100).toBeCloseTo(200);
  });

  it('cuts OCR from the natural strip and only then clamps width to 1600–2400', () => {
    const wide = mrzOcrTargetSize(3200, 280);
    expect(wide.width).toBe(MRZ_OCR_MAX_WIDTH);
    expect(wide.height).toBe(210);

    expect(mrzOcrTargetSize(1800, 200)).toEqual({ width: 1800, height: 200, scale: 1 });

    const up = mrzOcrTargetSize(1000, 120);
    expect(up.width).toBe(MRZ_OCR_MIN_WIDTH);
    expect(up.height).toBe(192);

    const tiny = mrzOcrTargetSize(400, 40);
    expect(tiny).toEqual({ width: 400, height: 40, scale: 1 });
  });

  it('moves and resizes the MRZ box in layout pixels and keeps it on the image', () => {
    const start = { x: 10, y: 20, w: 100, h: 40, angleDeg: 12 };
    expect(resizeCrop(start, 15, 8, 'se')).toMatchObject({ x: 10, y: 20, w: 115, h: 48, angleDeg: 12 });
    expect(resizeCrop(start, 10, 5, 'nw')).toMatchObject({ x: 20, y: 25, w: 90, h: 35 });
    const shifted = resizeCrop(start, -30, -40, 'move');
    expect(clampCropToImage(shifted, { width: 640, height: 480 })).toMatchObject({
      x: 0,
      y: 0,
      w: 100,
      h: 40,
      angleDeg: 12,
    });
  });
});
