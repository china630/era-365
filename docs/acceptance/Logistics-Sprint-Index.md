# Logistics — Sprint / Wave Index

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md)  
**Readiness:** [`Logistics-Product-Readiness-Matrix.md`](./Logistics-Product-Readiness-Matrix.md)  
**AC Matrix:** [`Logistics-Implementation-Matrix.md`](./Logistics-Implementation-Matrix.md)

**Closeout (2026-12-30 PR #243 round 5 + #266 logistics tenant):** CUID-safe sub lookup; kit BFF logout refresh revoke; logistics auth login/refresh tenant bind; Industry IM AC-LOG 🟡; Logistics PRM rollup unchanged. `logistics.yaml` untouched.

**Unified staff auth PR #227 audit (2026-12-26):** `UNIFIED-AUTH-01` API deepen; AC-*-AUTH-UNIFIED 🟡 ([Industry IM](./Industry-Unified-Auth-Implementation-Matrix.md)). No Scaffold ✅ / SHOW. Gate/Pilot/edition yaml unchanged. `era-readiness-matrix` N/A.

Header honesty = **Product Readiness** rollup (not «all ✅»).  
Current rollup: Gate ✅ · BE ✅ · UI 🟡 · Demo 🟡 · Sell: do not claim GA — pilot open  
2026-12-06: logistics image is built; droplet recreate stays paused. Gate / Sell / `logistics.yaml` unchanged.

---

## Wave board

| Wave | Gate | AC rollup (from Matrix) | Pilot-ready | Notes / log |
|------|------|-------------------------|-------------|-------------|
| W0 baseline | gate[x] | 🟡 | [ ] | `reports/logistics-stage-W0-signoff.md` scaffold-gate-pass |
| W1 BE scaffold green | gate[x] | ✅ (TENANT excl.) | [ ] | Negative-path suites; TENANT out of BE rollup |
| W1 honesty | gate[ ] | ✅ | [ ] | UAT lab signoff; UI/Demo still 🟡 |

## Backlog

| ID | Item | Status | Proof |
|----|------|--------|-------|
| S-1 | Stage-gate script green + signoff | [x] | `scripts/run-logistics-stage-gate.mjs` |
| S-2 | Pilot lab UAT-SMOKE signed | [ ] | `era-logistics/doc/UAT-SMOKE.md` |
| S-3 | Field / customer sign-off | [ ] | — |
| S-4 | BE deepen → Scaffold ✅ (excl. TENANT) | [x] | IM + `__tests__/log-*-negative.spec.ts` |
| S-RBAC | Logistics RBAC Variant A + custom roles | [~] | AC-LOG-RBAC 🟡; `/admin/access` clone + assign; system seed; UAT open — not Pilot |

Markers: `[ ]` · `[~]` · `[x]` · `[blocked]` · Gate: `gate[x]`
