# UI shell contract

Measured gate: `npm run qa:shell` (`e2e/shell-parity`). One app: `npm run qa:shell -- --project=clinic`. Workers are always 1. The gate is blocking in CI.

Satellite Playwright cookies use per-service `era_<service>_session` names from `e2e/shell-parity/apps.json` (`sessionCookie`), aligned with unified staff auth (not legacy `era_session`). Finance uses `era_finance_session`.

Finance is a browser-only Next app: shell-parity mocks `GET /api/auth/session`, `POST /api/auth/refresh`, and the me/subscription handshake in `e2e/shell-parity/specs/contract.spec.ts` (same pattern as control-plane `orch`). Unhandled non-auth `GET` responses stay `404` so the test fails fast on surprise API calls instead of hanging on a 10-minute timeout.

The numbers below are the contract. A page that misses one is a failure unless `e2e/shell-parity/allowlist/<app>.json` lists that assertion, viewport, route and locale. An allowlist entry whose measurement now matches the contract fails as stale and must be deleted.

## Decided (owner, 2026-12-06 23:45)

| Constant | Value |
|---|---|
| Header, left to right | status, plan, language, support, bell, organization, profile |
| Page title | 20px / 600 / `#34495E` / line-height 28px, top at y=80, including Finance |
| Satellite home | every industry satellite, hotel and bank included, serves a summary home at `/` inside this shell |
| Finance super-admin | `/admin/data` uses this shell; extra navigation is visible only to a super-admin |

"Plan" is the code's tier slot. "Language" is the AZ / RU / EN slot. Status is the operational slot to the left of plan (clock, offline, fiscal).

## Geometry

| Check | Value |
|---|---|
| Header | height 64, x = sidebar width, right edge = viewport |
| Sidebar | 280 expanded at 1440 and 1024. Rail 72 only after the user collapses it |
| Main padding at ≥1024 | 16 / 24 / 32 / 24 (top / right / bottom / left) |
| Header content inset | same horizontal padding as main (`px-3` / `sm:px-6`), so the title and the top-menu content share a left edge |
| Page column | full width of the padded main; no second padding and no `max-width` centering. Room plan and the clinic resource matrix stay full width of that column; the title is still `PageHeader` |
| Main padding at 390 | bottom 96 |
| Body | 12.8px on desktop (`html { font-size: 12.8px }` from lg + `body { font-size: 1rem }`; mobile stays 16px root), font-family starts with `"Segoe UI"`, background `#EBEDF0`, text `#34495E` |
| Sidebar link | height 32.5 at desktop root, 12.8px rem body, weight 600 active / 500 inactive, active colour `#2980B9` |
| Header right (1440) | status → plan → language → **support** → bell → organization → profile |
| Scroll | the document does not scroll; `main` does |
| Overlays | no `position: fixed; inset: 0` with `role="dialog"` outside `[data-era-modal]`. Full-screen boards keep the header visible |
| Bell | `aria-label` is the Azerbaijani string `Bildirişlər` |
| Copy | no raw i18n keys (`common.pageOf` and the same shape) |

Screenshots are artefacts. Pixel goldens are optional (`UPDATE_BASELINE=1`) and are not the pass/fail criterion.

## Desktop root scale

SSOT: `packages/satellite-kit/src/ui/era-desktop-root-scale.css` (import `@era/satellite-kit/ui/era-desktop-root-scale.css` in every ops `globals.css`). Desktop root is **12.8px** (80% of 16px). Public marketing on `era-365.online` sets `data-era-public-marketing="true"` on `<html>` via `LandingPageShell` so the compact root does not stack with `PUBLIC_SITE_SCALE_ROOT_CLASS` (`era-orchestrator/apps/web/lib/site/public-site-scale.ts`). Never use CSS `zoom` (ADR `docs/adr/era-desktop-root-rem-scale.md`).

Measured desktop geometry in the gate is the legacy 16px-root contract multiplied by `12.8/16` because shell chrome uses `rem`.

Typography in ops UI must use `rem` / Tailwind rem tokens — not `text-[Npx]` (`npm run lint:no-text-px`).

## Still open

Keeping the header above full-screen boards is a recommended value; it was not part of the 23:45 decision.

## Refreshing the allowlist

`UPDATE_ALLOWLIST=1 npm run qa:shell` rewrites each app file from the current misses and drops entries that now pass. Do that in the PR that removes a deviation. A new miss without a new entry fails the gate.

The harness answers `EventSource` (`Accept: text/event-stream`, or `/api/realtime/*`) with `text/event-stream` and an idle comment. A MIME console error from that mock is a harness bug, not an allowlist entry. Production streams are not part of this mock.
