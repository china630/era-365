# Retail — Sprint / Wave Index

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md)  
**Readiness:** [`Retail-Product-Readiness-Matrix.md`](./Retail-Product-Readiness-Matrix.md)  
**AC Matrix:** [`Retail-Implementation-Matrix.md`](./Retail-Implementation-Matrix.md)

**SHARED Nest request tenant PR #259 (2026-12-30):** `UNIFIED-AUTH-01` / AC-RET-TENANT / AC-RTL-AUTH-UNIFIED deepen — explicit ALS on login, optional bind without route-grant on public/S2S, Postgres integration with real cookies. Still 🟡 (field two-org UAT open). **No** Scaffold ✅ / SHOW. Gate / Pilot / `retail.yaml` sell unchanged. `era-readiness-matrix` N/A.

**Unified staff auth PR #227 audit (2026-12-26):** `UNIFIED-AUTH-01` API deepen; AC-*-AUTH-UNIFIED 🟡 ([Industry IM](./Industry-Unified-Auth-Implementation-Matrix.md)). No Scaffold ✅ / SHOW. Gate/Pilot/edition yaml unchanged. `era-readiness-matrix` N/A.

Header honesty = **Product Readiness** rollup (not «all ✅»).  
Current rollup: Gate ✅ (scaffold only) · BE ✅ · UI 🟡 · Sell: do not claim GA — fiscal/marketplace field open  
**Event token (2026-12-10):** production shift open uses only `SATELLITE_EVENT_SERVICE_TOKEN`. No new Scaffold ✅. Does not change the rollup. `retail.yaml` untouched. `era-readiness-matrix` N/A.
**Nest query URL (2026-11-26):** product search, import, fiscal devices, offline sync, login journal, open shifts, prescription queue, and settlement confirmation build the request URL in the Nest handler. Does not change the rollup. `retail.yaml` untouched. Not on the droplet until the next retail image.
**BE honesty (Wave 8):** Scaffold BE ✅ with AC-RET-FISCAL **excluded from rollup** (External ⏸ / STUB; stays Scaffold 🟡). TENANT still out.

---

## Wave board

| Wave | Gate | AC rollup (from Matrix) | Pilot-ready | Notes / log |
|------|------|-------------------------|-------------|-------------|
| W0 baseline | gate[x] | 🟡 | [ ] | reports/retail-stage-W0-signoff.md scaffold-gate-pass |
| Green-BE W2 | gate[x] | 🟡 | [ ] | POS+STOCK Scaffold ✅; FISCAL External kept BE 🟡 |
| Green-BE W8 | gate[x] | ✅ | [ ] | FISCAL excl. from BE rollup (Hotel INT); TENANT still out |
| W1 honesty | gate[ ] | ✅ | [ ] | Close P0 residuals; UAT lab signoff |

## Backlog

| ID | Item | Status | Proof |
|----|------|--------|-------|
| S-1 | Stage-gate script green + signoff | [~] | `scripts/run-retail-stage-gate.mjs` |
| S-2 | Pilot lab UAT-SMOKE signed | [ ] | `era-retail-pos/doc/UAT-SMOKE.md` |
| S-3 | Field / customer sign-off | [ ] | — |
| S-4 | Green Scaffold BE Wave 8 (FISCAL excl.) | [x] | IM + PRM; FISCAL stays 🟡 External |
| S-RBAC | Retail RBAC Variant A + custom roles | [~] | AC-RET-RBAC 🟡; `/admin/access` clone + assign; system seed; UAT open — not Pilot |

Markers: `[ ]` · `[~]` · `[x]` · `[blocked]` · Gate: `gate[x]`
