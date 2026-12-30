# Auto Service — Sprint / Wave Index

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md)  
**Readiness:** [`Auto-Product-Readiness-Matrix.md`](./Auto-Product-Readiness-Matrix.md)  
**AC Matrix:** [`Auto-Implementation-Matrix.md`](./Auto-Implementation-Matrix.md)

**Unified staff auth PR #227 audit (2026-12-26):** `UNIFIED-AUTH-01` API deepen; AC-*-AUTH-UNIFIED 🟡 ([Industry IM](./Industry-Unified-Auth-Implementation-Matrix.md)). No Scaffold ✅ / SHOW. Gate/Pilot/edition yaml unchanged. `era-readiness-matrix` N/A.

**Request-scoped tenant PR9 (2026-12-30):** `AS-TENANT-01` API HEADLESS (`nest/bridge.ts`, `check:nest-request-tenant` enforce, Postgres integration). Production SHARED still off; AC-AUTO-TENANT 🟡 unchanged (field two-org UAT open). No Scaffold ✅ / SHOW.

Header honesty = **Product Readiness** rollup (not «all ✅»).  
Current rollup: Gate ✅ (scaffold only) · BE ✅ · UI 🟡 · Sell: do not claim GA — pilot open  
2026-12-06: auto-service image is built; droplet recreate stays paused. Gate / Sell / `auto.yaml` unchanged.

---

## Wave board

| Wave | Gate | AC rollup (from Matrix) | Pilot-ready | Notes / log |
|------|------|-------------------------|-------------|-------------|
| W0 baseline | gate[x] | ✅ | [ ] | `reports/auto-stage-W0-signoff.md` scaffold-gate-pass; Green-BE negative specs |
| W1 honesty | gate[ ] | ✅ | [ ] | UAT lab signoff; close P0 residuals |

## Backlog

| ID | Item | Status | Proof |
|----|------|--------|-------|
| S-1 | Stage-gate script green + signoff | [x] | `scripts/run-auto-stage-gate.mjs` |
| S-2 | Pilot lab UAT-SMOKE signed | [ ] | `era-auto-service/doc/UAT-SMOKE.md` |
| S-3 | Field / customer sign-off | [ ] | — |
| S-RBAC | Auto RBAC Variant A + custom roles | [~] | AC-AUT-RBAC 🟡; `/admin/access` clone + assign; system seed; UAT open — not Pilot |

Markers: `[ ]` · `[~]` · `[x]` · `[blocked]` · Gate: `gate[x]`
