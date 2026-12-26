# ADR: UI geometry invariants

**Status:** Accepted  
**Date:** 2026-12-12  
**Related:** `e2e/ui-geometry/` · `npm run test:ui:geometry` · `.github/workflows/ui-geometry.yml`

## Context

Pixel screenshot diffs fail when a label shifts by one pixel. The layout bugs that matter are measurable: an unsized SVG that fills a button, a checkbox stretched with `h-9 w-full`, a second copy of the same field, a list of more than 50 rows clipped by `overflow: hidden`, a page wider than the viewport, or a `pageerror` / `console.error` while the form opens.

## Decision

`checkUiGeometryInvariants` measures the open page, or the topmost `role="dialog"` when one is open, plus any portaled `role="listbox"`:

- Visible SVG icons inside buttons, links, dialogs, lists, and tables stay at most 40px on each side. An ancestor with `data-ui-geometry-allow` opts out an illustration, chart, or logo.
- Visible checkboxes and radios stay at most 32px on each side and are not stretched across a wide parent.
- `documentElement.scrollWidth` stays within 2px of the viewport. A dialog does not extend past the viewport, and a Save / Book / Add / Register button can be scrolled into view.
- A list with more than 50 rows fails when an ancestor clips it (`overflow: hidden` or `clip`) and the content is taller than the box. `overflow: auto` or `scroll` is fine.
- Visible `<label>` text is unique inside the measured root.
- Two controls fail only when their boxes cover at least 80% of both areas. A calendar button sitting on a date input does not.
- The suite records `pageerror` and critical `console.error` (favicon, React DevTools, and ResizeObserver loop are ignored).
- Playwright uses `screenshot: 'only-on-failure'`. There is no `toHaveScreenshot` baseline.

Hotel and clinic smoke tests sign a synthetic staff session, stub `/api/**` with `page.route`, and open the key forms. `/fo/groups` checks that a 20-room group stays one table row and that the saved card opens on the Group chip. They do not need a database. Clinic `/admin/program-templates` checks that a fixed package and a dynamic package each show one quota editor, and that convert-to-dynamic is a separate dialog. `ModalShell` does not put `aria-hidden` on the element that wraps the dialog, so the dialog stays in the accessibility tree. The support launcher reads `document.documentElement.lang` after mount so an English or Russian page does not hydrate-mismatch.

## Consequences

`npm run test:ui:geometry` runs one Playwright worker. GitHub Actions workflow `ui-geometry.yml` runs on pull requests to `dev` or `master` that touch the suite, hotel, clinic, or satellite-kit, and uploads screenshots only when the job fails. This does not change Gate, Pilot, edition yaml, or readiness percentages. No new Scaffold ✅.
