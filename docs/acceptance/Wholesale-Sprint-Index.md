# Wholesale — Sprint / Wave Index

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md)  
**Readiness:** [`Wholesale-Product-Readiness-Matrix.md`](./Wholesale-Product-Readiness-Matrix.md)  
**AC Matrix:** [`Wholesale-Implementation-Matrix.md`](./Wholesale-Implementation-Matrix.md)

**PR11 wave 3 (2026-12-30):** Nest per-request tenant enforce (`era-wholesale.json`); CI `wholesale-integration.yml` + isolated DB global-setup fix (`19f238a87`); coverage `WS-TENANT-REQ-01` / UNIFIED-AUTH-01 actors updated; `check:acceptance:strict` on closeout. AC-WHL-AUTH-UNIFIED API proof deepen — still 🟡 (no field SHARED UAT). Rollup/Gate/`wholesale.yaml` unchanged.

**Unified staff auth PR #227 audit (2026-12-26):** `UNIFIED-AUTH-01` API deepen; AC-*-AUTH-UNIFIED 🟡 ([Industry IM](./Industry-Unified-Auth-Implementation-Matrix.md)). No Scaffold ✅ / SHOW. Gate/Pilot/edition yaml unchanged. `era-readiness-matrix` N/A.

Header honesty = **Product Readiness** rollup (not «all ✅»).  
Current rollup: Gate ✅ · BE ✅ · UI 🟡 · Demo 🟡 · Sell: do not claim GA — pilot open  
2026-12-10: production credit-limit calls require `FINANCE_INTERNAL_SERVICE_TOKEN`. No new Scaffold ✅. Rollup, Gate, Pilot, and `wholesale.yaml` unchanged.
2026-12-06: wholesale image is built; droplet recreate stays paused. Gate / Sell / `wholesale.yaml` unchanged.

---

## Wave board

| Wave | Gate | AC rollup (from Matrix) | Pilot-ready | Notes / log |
|------|------|-------------------------|-------------|-------------|
| W0 baseline | gate[x] | 🟡 | [ ] | `reports/wholesale-stage-W0-signoff.md` scaffold-gate-pass |
| W1 BE scaffold green | gate[x] | ✅ (TENANT excl.) | [ ] | Negative-path suites; TENANT out of BE rollup |
| W1 honesty | gate[ ] | ✅ | [ ] | UAT lab signoff; UI/Demo still 🟡 |

## Backlog

| ID | Item | Status | Proof |
|----|------|--------|-------|
| S-1 | Stage-gate script green + signoff | [x] | `scripts/run-wholesale-stage-gate.mjs` |
| S-2 | Pilot lab UAT-SMOKE signed | [ ] | `era-wholesale/doc/UAT-SMOKE.md` |
| S-3 | Field / customer sign-off | [ ] | — |
| S-4 | BE deepen → Scaffold ✅ (excl. TENANT) | [x] | IM + `__tests__/ws-*-negative.spec.ts` |
| S-RBAC | Wholesale RBAC Variant A + custom roles | [~] | AC-WHS-RBAC 🟡; `/admin/access` clone + assign; system seed; UAT open — not Pilot |

Markers: `[ ]` · `[~]` · `[x]` · `[blocked]` · Gate: `gate[x]`
