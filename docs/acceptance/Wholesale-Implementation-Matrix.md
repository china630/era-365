# Wholesale — Implementation Matrix (AC / Scaffold BE)

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md) §3.2  
**Not readiness:** for sell/show/UI use [`Wholesale-Product-Readiness-Matrix.md`](./Wholesale-Product-Readiness-Matrix.md)  
**Coverage facts:** [`COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md)

**Legend:** Scaffold ✅ / 🟡 / `[ ]` · Pilot-ready `[x]` / `[ ]` / ⏸  
**Scaffold ✅** only with PRD wording + negative path + no Critical residual + not field-intent.

**Closeout checklist (2026-12-31 ERA Acceptance Standard — PR #287 fiscal queue tenant):** (1) COVERAGE `wholesale.md` WS-TENANT-REQ-01 actors; (2) IM AC-WS-TENANT **🟡** (fiscal pool isolated — not Scaffold ✅); (3) PRM Gate/BE/UI/Demo/Pilot/rollup **unchanged**; (4) Sprint note — `wholesale.yaml` untouched; (5) `check:acceptance` + `:strict`; (6) `era-readiness-matrix` N/A.

**Request tenant (2026-12-30 PR11 wave 3, head `19f238a87` + PR #287 fiscal):** Nest per-request org bind; Postgres integration **16** + CI `wholesale-integration.yml`. Fiscal drain orch `industry_wholesale` + per-org ALS (**PR #287**). AC-WS-TENANT stays 🟡 (no production SHARED). Open: refresh `sub` → kit PR #243.

**Closeout (2026-12-23 Omnitech fiscal queue):** No new Scaffold ✅. Counter fiscal stays STUB/External. Prisma `FiscalSaleQueue` + background drain + B2B order completion on counter pay. Gate/Pilot/`wholesale.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 Omnitech queue IN_FLIGHT):** Shared kit queue acquire; wholesale unchanged. Gate/Pilot/`wholesale.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-10 finance token):** No new Scaffold ✅. Production credit-limit calls require `FINANCE_INTERNAL_SERVICE_TOKEN` and do not borrow another token. No PRD AC sentence for that split. Gate/Pilot/`wholesale.yaml` untouched. `era-readiness-matrix` N/A.

**BE deepen (2026-08-17):** Negative-path suites landed — `__tests__/ws-ord-negative.spec.ts`, `ws-pick-negative.spec.ts`, `ws-credit-negative.spec.ts`, `ws-plat-negative.spec.ts`. TENANT stays out of BE rollup.

**Civil date labels (2026-10-30):** Import-order due dates render `дд.мм.гггг` via `bakuDateDisplay`. No Scaffold ✅ / Pilot change.

---

## AC rollup

| AC ID | Intent (PRD) | Scaffold | Pilot-ready | Proof | Notes / COVERAGE |
|-------|--------------|----------|-------------|-------|------------------|
| AC-WS-ORD | B2B order + confirm shipment event | ✅ | [ ] | `__tests__/ws-ord-negative.spec.ts` + DELIVERY-WHOLESALE MVP | Negative: module gate 403; confirm unknown order 404; create validation 400 |
| AC-WS-PICK | Pick lists + line confirm | ✅ | [ ] | `__tests__/ws-pick-negative.spec.ts` + pick-lists API/UI | Negative: qtyPicked over-ordered; missing line/order 404 |
| AC-WS-CREDIT | Credit limit via Finance (live or stub) | ✅ | [ ] | `__tests__/ws-credit-negative.spec.ts` + GET /api/credit-limit | Negative: Finance-down → explicit `env_stub_fallback` / `env_stub` (not silent finance_api); missing counterpartyId 400 |
| AC-WS-PLAT | Platform add-ons on order confirm | ✅ | [ ] | `__tests__/ws-plat-negative.spec.ts` + portal/pay hooks | Negative: events/dispatch missing/wrong token → 401; notify soft-skip when token unset |
| AC-WS-TENANT | SHARED pool: `organizationId` on ops rows + composite uniques | 🟡 | [ ] | CP-TENANT-01; kit tenant extension; `wholesale-shared-auth-tenant.integration.spec.ts` + `wholesale-integration.yml` | **Excluded from Scaffold BE rollup.** Schema + filter + Nest per-request bind landed; not Scaffold ✅ (no live SHARED pool / field two-org UAT) |
| AC-WHS-RBAC | Configurable role×permission matrix + custom roles (Variant A) | 🟡 | [ ] | `wholesale-rbac` + `wholesale-rbac-doors` + page/API inventory + role-name grep; ADR wholesale-domain-permissions-and-rbac; `/admin/access` entity grid, catalog v2, clone + assign | **Out of BE rollup** until field UAT; do not flip Scaffold ✅ without Pilot evidence |

**Edition / wave rollup (BE, in-scope)** = worst(ORD, PICK, CREDIT, PLAT) → **✅**.  
AC-WS-TENANT is 🟡 (schema+filter) and stays **out of Scaffold BE rollup** until a live SHARED pool + field isolation UAT.  
AC-WHS-RBAC is 🟡 (Variant A landed; field UAT open) and stays **out of Scaffold BE rollup**.  
Do not call this table «product readiness».

### Residual register

| AC | Residual | Severity | Status |
|----|----------|----------|--------|
| AC-WS-TENANT | Live SHARED pool + field isolation UAT | Out of BE rollup | Schema+filter only |
| AC-WHS-RBAC | Field UAT / SHOW | Out of BE rollup | SCREEN until signoff |
| Pilot lab / field | UAT signoff / customer | Out of BE plan | Owned by UI/lab plan |

### Negative-path proof index

| Suite | AC |
|-------|----|
| `era-wholesale/__tests__/ws-ord-negative.spec.ts` | AC-WS-ORD |
| `era-wholesale/__tests__/ws-pick-negative.spec.ts` | AC-WS-PICK |
| `era-wholesale/__tests__/ws-credit-negative.spec.ts` | AC-WS-CREDIT |
| `era-wholesale/__tests__/ws-plat-negative.spec.ts` | AC-WS-PLAT |
| `era-wholesale/__tests__/wholesale-rbac.spec.ts` | AC-WHS-RBAC |
| `era-wholesale/__tests__/wholesale-rbac-doors.spec.ts` | AC-WHS-RBAC |
| `era-wholesale/__tests__/wholesale-rbac-inventory.spec.ts` | AC-WHS-RBAC |
| `era-wholesale/__tests__/wholesale-rbac-role-name-grep.spec.ts` | AC-WHS-RBAC |
| `era-wholesale/__tests__/integration/wholesale-shared-auth-tenant.integration.spec.ts` | AC-WS-TENANT (API negatives); AC-WHL-AUTH-UNIFIED (Industry IM) |
