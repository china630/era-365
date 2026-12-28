# ADR: Desktop UI density via root `rem` scale (not CSS `zoom`)

**Status:** Accepted  
**Date:** 2026-12-28  
**Deciders:** product owner (ERA 365 NAFTA, decision 2A)  

## Context

Dense ops UIs (hotel room plan / шахматка, finance grids, clinic boards) need roughly **80% of the legacy 16px design** on desktop without breaking pointer math, overlays, or print layouts.

CSS `zoom` on `html` or `body`:

- Skews `getBoundingClientRect()` and drag hit-testing versus native event coordinates on the room plan grid.
- Misaligns `position: fixed` modals, portaled menus, and sticky table headers relative to the scaled layout box.
- Behaves inconsistently across engines for nested transforms and WebKitGTK (cloud CI browser).

## Decision

1. **Single root scale (SSOT):** `packages/satellite-kit/src/ui/era-desktop-root-scale.css` sets `html { font-size: 12.8px }` from `min-width: 1024px` (exactly `16px × 0.8`). Mobile/tablet keep the browser default `16px` root.
2. **Typography and spacing** in ops UI use **`rem` or Tailwind `rem` tokens** (`text-base`, `text-[0.8125rem]`, `h-9`, …). Hardcoded Tailwind `text-[Npx]` is forbidden in app and kit source (see `scripts/lint-no-text-px.mjs`).
3. **`body { font-size: 1rem }`** everywhere ops shells import the root scale. No satellite-local `body { font-size: 13px }` overrides.
4. **Public marketing** opts out via `html[data-era-public-marketing="true"] { font-size: 16px }` so the compact root does not stack with the public site scale layer (`docs/UI_SHELL_CONTRACT.md`).
5. **Shell-parity contract** geometry uses `DESKTOP_ROOT_FONT_PX / 16` as the multiplier for legacy 16px-root baselines (`e2e/shell-parity/contract.mjs`).

`--era-scale: 0.8` is defined on `html` at desktop breakpoints for components that need explicit `calc()` (e.g. room plan min column widths).

## Consequences

- Visual size steps down slightly versus the interim `13px` root; all `rem`-based chrome scales together.
- Room plan row/column constants must be authored in `rem` so drag-and-drop column math matches layout.
- CI blocks new `text-[Npx]` literals; existing debt is removed by codemod `scripts/migrate-text-px-to-rem.mjs`.

## References

- `DESIGN.md` (base UI size)
- `docs/UI_SHELL_CONTRACT.md`
- `packages/satellite-kit/src/ui/era-desktop-root-scale.css`