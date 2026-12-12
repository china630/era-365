# ADR: On-demand UI pixel diffs

**Status:** Accepted  
**Date:** 2026-12-12  
**Related:** `e2e/ui-pixel/` · `npm run test:ui:pixel` · `.github/workflows/ui-pixel.yml` · [`ui-geometry-invariants`](ui-geometry-invariants.md)

## Context

Bounding-box checks catch stretched controls and clipped lists. They do not catch a color, spacing, or alignment change that still satisfies the box limits. Full-page screenshot diffs are noisy when they run on every pull request: Linux font rendering and animation frames fail the job for reasons that are not a product bug. The existing `e2e/design-regression` job needs Docker and a demo login, and its pixel compare stays off in CI for that reason.

## Decision

Hotel and clinic key screens have a separate Playwright `toHaveScreenshot` suite under `e2e/ui-pixel/`. It reuses the geometry `/api/**` mocks and the synthetic staff session. The signing key is generated in the Playwright config. The suite does not read a catalog secret.

The clock is fixed, animations are disabled, the viewport is 1440×900, and screenshots allow `maxDiffPixelRatio` 0.01 with color `threshold` 0.2. Baselines are Linux headless Chromium.

`npm run test:ui:pixel` compares. `npm run test:ui:pixel:update` rewrites baselines. GitHub Actions workflow `ui-pixel.yml` runs on `workflow_dispatch` and once a week (Sunday 03:15 UTC, compare only). It does not run on `pull_request` or `push`. `update_baselines` uploads PNGs as an artifact and does not commit.

`ci.yml` does not call this suite. A layout change that should move the pixels is committed by a person after a local update or after downloading the artifact.

## Consequences

No Gate, Pilot, edition yaml, or readiness change. No new Scaffold ✅. Geometry smoke stays the pull-request check for box invariants. Pixel diffs are a manual and weekly look, not a merge gate.
