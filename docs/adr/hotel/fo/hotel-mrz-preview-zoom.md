# Hotel MRZ preview zoom and natural-pixel crop

## Status

Accepted (2026-12-12).

## Context

Reception scans passports as large bitmaps (about 4000×3000, or an A4 page at 300 dpi). `PassportScanModal` showed that file with `max-h-[480px] max-w-full`, so the MRZ lines were too small to box accurately and Tesseract often returned no MRZ.

The crop math already multiplied the on-screen box by `naturalWidth / clientWidth`. A box drawn on the fitted preview was sampled from the source bitmap, not from the 480px preview. The miss was placement: the operator could not see the strip, so the box landed on the wrong pixels. There was no zoom, so `clientWidth` stayed at the fit size.

`MrzLiveFrame` is a text area (red until check digits pass). `apps/guest-app` `MrzCameraFrame` is a live barcode camera, not a still-image crop. Neither path downscales a passport bitmap for OCR.

## Decision

- 100% is fit-to-preview (no upscale past 1:1). Buttons and the mouse wheel zoom by 1.2× up to 500%. The wheel uses a non-passive listener and `preventDefault`. The point under the cursor stays fixed; the buttons keep the center of the preview fixed.
- Pan is the preview scroll bars, plus a Move mode that drags the scan. Select MRZ draws, moves, and resizes the box. The two gestures do not share one drag.
- The box is stored in image layout pixels and scaled when zoom changes. Sampling uses `naturalWidth / renderedWidth` and `naturalHeight / renderedHeight` from the image border box, which already includes scroll. The canvas is cut from that natural region.
- After the natural cut, the OCR bitmap is scaled only to keep the strip near 1600–2400px wide. Upscale stops at 2×, so a tiny box is not blown up into unreadability. Wider crops (a whole 4000px page) are scaled down to 2400px.
- Skew −45…+45 and the vertical-strip 90/270 pass stay as they were. Guest-app and `MrzLiveFrame` are unchanged.

## Consequences

- HOT-MRZ-01 stays API. AC-HOT-MRZ stays 🟡. Field UAT §2 3a is still open. This ADR does not change sell or `hotel.yaml`.
- `__tests__/mrz-preview-geometry.spec.ts` locks the fit, zoom, scroll, and natural-width mapping.
