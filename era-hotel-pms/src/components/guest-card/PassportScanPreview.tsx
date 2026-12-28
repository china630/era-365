'use client';

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { useTranslations } from 'next-intl';
import {
  GHOST_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from '@era/satellite-kit/ui';
import { clientPointInBox, cropRectFromPoints, type CropRect } from '@/lib/mrz/crop-rect';
import {
  clampCropToImage,
  clampZoom,
  fitContainSize,
  layoutSize,
  MRZ_ZOOM_MAX,
  MRZ_ZOOM_MIN,
  nextZoom,
  resizeCrop,
  scaleCropForZoom,
  scrollToKeepPoint,
  zoomPercent,
  type CropHandle,
} from '@/lib/mrz/preview-geometry';

const HANDLE_CLASS =
  'absolute z-10 h-2.5 w-2.5 border border-[#2980B9] bg-white p-0';

const HANDLES: { id: CropHandle; className: string }[] = [
  { id: 'nw', className: 'left-0 top-0 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize' },
  { id: 'ne', className: 'right-0 top-0 translate-x-1/2 -translate-y-1/2 cursor-nesw-resize' },
  { id: 'sw', className: 'left-0 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-nesw-resize' },
  { id: 'se', className: 'right-0 bottom-0 translate-x-1/2 translate-y-1/2 cursor-nwse-resize' },
  { id: 'n', className: 'left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 cursor-ns-resize' },
  { id: 's', className: 'left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2 cursor-ns-resize' },
  { id: 'w', className: 'left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize' },
  { id: 'e', className: 'right-0 top-1/2 translate-x-1/2 -translate-y-1/2 cursor-ew-resize' },
];

export function PassportScanPreview({
  src,
  busy,
  drag,
  onDrag,
  onReady,
  onError,
  imgRef,
}: {
  src: string;
  busy: boolean;
  drag: CropRect | null;
  onDrag: (crop: CropRect) => void;
  onReady: (ready: boolean) => void;
  onError: () => void;
  imgRef: RefObject<HTMLImageElement | null>;
}) {
  const t = useTranslations('guestCard');
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<CropRect | null>(drag);
  const zoomRef = useRef(1);
  const fitRef = useRef({ width: 0, height: 0 });
  const pendingScroll = useRef<{ scrollLeft: number; scrollTop: number } | null>(null);
  const pointerCleanup = useRef<(() => void) | null>(null);
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<'select' | 'pan'>('select');
  const [natural, setNatural] = useState({ width: 0, height: 0 });
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [seenSrc, setSeenSrc] = useState(src);
  if (seenSrc !== src) {
    setSeenSrc(src);
    setZoom(1);
    zoomRef.current = 1;
    setMode('select');
    setNatural({ width: 0, height: 0 });
  }

  useEffect(() => {
    dragRef.current = drag;
  }, [drag]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      setViewport({ width: el.clientWidth, height: el.clientHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [src]);

  const fit =
    natural.width > 0 && viewport.width > 0
      ? fitContainSize(natural, viewport)
      : { width: 0, height: 0, scale: 1 };
  fitRef.current = fit;
  const layout = fit.width > 0 ? layoutSize(fit, zoom) : null;

  function stopPointer() {
    pointerCleanup.current?.();
    pointerCleanup.current = null;
  }

  useEffect(() => () => stopPointer(), []);

  function applyZoom(
    nextRaw: number,
    scroll: { scrollLeft: number; scrollTop: number } | null,
  ) {
    const prev = zoomRef.current;
    const next = clampZoom(nextRaw);
    const current = dragRef.current;
    if (current && prev !== next) {
      const scaled = scaleCropForZoom(current, prev, next);
      dragRef.current = scaled;
      onDrag(scaled);
    }
    zoomRef.current = next;
    pendingScroll.current = scroll;
    setZoom(next);
  }

  useLayoutEffect(() => {
    const pending = pendingScroll.current;
    const el = viewportRef.current;
    if (!pending || !el) return;
    el.scrollLeft = pending.scrollLeft;
    el.scrollTop = pending.scrollTop;
    pendingScroll.current = null;
  }, [zoom]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (busy || fitRef.current.width <= 0) return;
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const prev = zoomRef.current;
      const next = nextZoom(prev, event.deltaY < 0 ? 1 : -1);
      const scroll = scrollToKeepPoint({
        prevZoom: prev,
        nextZoom: next,
        cursorX: event.clientX - rect.left,
        cursorY: event.clientY - rect.top,
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
        viewportWidth: el.clientWidth,
        viewportHeight: el.clientHeight,
        fitWidth: fitRef.current.width,
        fitHeight: fitRef.current.height,
      });
      applyZoom(next, scroll);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
    // applyZoom closes over onDrag; rebinding on drag/busy keeps the crop scale in sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, busy, onDrag]);

  function zoomByButton(direction: 1 | -1) {
    const el = viewportRef.current;
    if (!el || fit.width <= 0) return;
    const prev = zoomRef.current;
    const next = nextZoom(prev, direction);
    const scroll = scrollToKeepPoint({
      prevZoom: prev,
      nextZoom: next,
      cursorX: el.clientWidth / 2,
      cursorY: el.clientHeight / 2,
      scrollLeft: el.scrollLeft,
      scrollTop: el.scrollTop,
      viewportWidth: el.clientWidth,
      viewportHeight: el.clientHeight,
      fitWidth: fit.width,
      fitHeight: fit.height,
    });
    applyZoom(next, scroll);
  }

  function pointOnImage(clientX: number, clientY: number) {
    const image = imgRef.current;
    if (!image) return { x: 0, y: 0 };
    return clientPointInBox(clientX, clientY, image.getBoundingClientRect());
  }

  function track(move: (event: PointerEvent) => void) {
    stopPointer();
    const end = () => stopPointer();
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    pointerCleanup.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }

  function onLayerPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (busy || event.button !== 0) return;
    event.preventDefault();
    const viewportEl = viewportRef.current;
    if (mode === 'pan' && viewportEl) {
      const originX = event.clientX;
      const originY = event.clientY;
      const scrollLeft = viewportEl.scrollLeft;
      const scrollTop = viewportEl.scrollTop;
      track((moveEvent) => {
        viewportEl.scrollLeft = scrollLeft - (moveEvent.clientX - originX);
        viewportEl.scrollTop = scrollTop - (moveEvent.clientY - originY);
      });
      return;
    }
    const origin = pointOnImage(event.clientX, event.clientY);
    onDrag({ x: origin.x, y: origin.y, w: 0, h: 0, angleDeg: 0 });
    track((moveEvent) => {
      const image = imgRef.current;
      if (!image) return;
      const box = image.getBoundingClientRect();
      onDrag(cropRectFromPoints(origin, clientPointInBox(moveEvent.clientX, moveEvent.clientY, box), 0));
    });
  }

  function onHandlePointerDown(event: ReactPointerEvent<HTMLElement>, handle: CropHandle) {
    if (busy || mode !== 'select' || event.button !== 0 || !drag) return;
    event.preventDefault();
    event.stopPropagation();
    const start = drag;
    const originX = event.clientX;
    const originY = event.clientY;
    track((moveEvent) => {
      const image = imgRef.current;
      if (!image) return;
      const box = image.getBoundingClientRect();
      const next = clampCropToImage(
        resizeCrop(start, moveEvent.clientX - originX, moveEvent.clientY - originY, handle),
        { width: box.width, height: box.height },
      );
      onDrag(next);
    });
  }

  const percent = zoomPercent(zoom);
  const zoomLabel = t('mrzZoomLevel', { percent });
  const atMin = zoom <= MRZ_ZOOM_MIN + 0.001;
  const atMax = zoom >= MRZ_ZOOM_MAX - 0.001;

  return (
    <div className="space-y-2">
      <div role="group" aria-label={t('mrzZoomToolbar')} className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          className={`${SECONDARY_BUTTON_CLASS} w-8 !px-0`}
          aria-label={t('mrzZoomOut')}
          title={t('mrzZoomOut')}
          disabled={busy || atMin || !layout}
          onClick={() => zoomByButton(-1)}
        >
          −
        </button>
        <span
          role="status"
          aria-live="polite"
          aria-label={zoomLabel}
          className="inline-flex h-8 min-w-[4.5rem] shrink-0 items-center justify-center text-[0.8125rem] tabular-nums text-[#34495E]"
        >
          {percent}%
        </span>
        <button
          type="button"
          className={`${SECONDARY_BUTTON_CLASS} w-8 !px-0`}
          aria-label={t('mrzZoomIn')}
          title={t('mrzZoomIn')}
          disabled={busy || atMax || !layout}
          onClick={() => zoomByButton(1)}
        >
          +
        </button>
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          aria-label={t('mrzZoomFit')}
          title={t('mrzZoomFit')}
          disabled={busy || !layout}
          onClick={() => {
            const el = viewportRef.current;
            if (el) {
              pendingScroll.current = { scrollLeft: 0, scrollTop: 0 };
            }
            applyZoom(MRZ_ZOOM_MIN, { scrollLeft: 0, scrollTop: 0 });
          }}
        >
          {t('mrzZoomFit')}
        </button>
        <button
          type="button"
          className={mode === 'select' ? SECONDARY_BUTTON_CLASS : GHOST_BUTTON_CLASS}
          aria-pressed={mode === 'select'}
          title={t('mrzSelect')}
          disabled={busy}
          onClick={() => setMode('select')}
        >
          {t('mrzSelect')}
        </button>
        <button
          type="button"
          className={mode === 'pan' ? SECONDARY_BUTTON_CLASS : GHOST_BUTTON_CLASS}
          aria-pressed={mode === 'pan'}
          title={t('mrzPan')}
          disabled={busy}
          onClick={() => setMode('pan')}
        >
          {t('mrzPan')}
        </button>
      </div>
      <div
        ref={viewportRef}
        className="relative h-[420px] max-h-[50vh] w-full overflow-auto overscroll-contain rounded border border-[#D5DADF] bg-[#F4F5F7]"
        onContextMenu={(event) => event.preventDefault()}
      >
        <div
          className="relative"
          style={layout ? { width: layout.width, height: layout.height } : undefined}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={src}
            alt=""
            draggable={false}
            onDragStart={(event) => event.preventDefault()}
            onLoad={(event) => {
              const image = event.currentTarget;
              setNatural({ width: image.naturalWidth, height: image.naturalHeight });
              onReady(true);
            }}
            onError={onError}
            style={layout ? { width: layout.width, height: layout.height } : undefined}
            className={
              layout
                ? 'pointer-events-none block max-h-none max-w-none select-none'
                : 'pointer-events-none block max-h-full max-w-full select-none'
            }
          />
          {layout ? (
            <div
              className={`absolute inset-0 touch-none ${mode === 'pan' ? 'cursor-grab' : 'cursor-crosshair'}`}
              onPointerDown={onLayerPointerDown}
            />
          ) : null}
          {drag && layout ? (
            <div
              className={`absolute border-2 border-[#2980B9] bg-[#2980B9]/15 ${mode === 'select' ? 'cursor-move' : 'pointer-events-none'}`}
              style={{
                left: drag.x,
                top: drag.y,
                width: drag.w,
                height: drag.h,
                transform: `rotate(${drag.angleDeg}deg)`,
                transformOrigin: 'center center',
              }}
              onPointerDown={(event) => onHandlePointerDown(event, 'move')}
            >
              {mode === 'select'
                ? HANDLES.map((handle) => (
                    <button
                      key={handle.id}
                      type="button"
                      tabIndex={-1}
                      aria-label={t('mrzCropHandle', { edge: handle.id })}
                      className={`${HANDLE_CLASS} ${handle.className}`}
                      onPointerDown={(event) => onHandlePointerDown(event, handle.id)}
                    />
                  ))
                : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
