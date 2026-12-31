# Retail — Implementation Matrix (AC / Scaffold BE)

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md) §3.2  
**Not readiness:** for sell/show/UI use [`Retail-Product-Readiness-Matrix.md`](./Retail-Product-Readiness-Matrix.md)  
**Coverage facts:** [`COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md)

**Legend:** Scaffold ✅ / 🟡 / `[ ]` · Pilot-ready `[x]` / `[ ]` / ⏸  
**Scaffold ✅** only with PRD wording + negative path + no Critical residual + not field-intent.

**Closeout (2026-12-31 PR #287 fiscal queue tenant):** COVERAGE retail fiscal note; pool `industry_retail`. AC-RET-TENANT 🟡 unchanged. No Scaffold ✅. Gate/Pilot/`retail.yaml` untouched. `check:acceptance` + `:strict`. `era-readiness-matrix` N/A.

**Closeout (2026-12-30 PR6 retail SHARED Nest request tenant, review follow-up):** Optional Nest wrapper skips API route-grant on public/S2S paths (`skipApiRouteGrant`) while binding tenant; `runWithNestHttp` for import/staff; print chrome uses request org; in-house PMS always sends `x-era-organization-id`; Postgres integration `retail-shared-auth-tenant.integration.spec.ts` with real `era_retail_session` cookies. **AC-RET-TENANT stays 🟡** (integration + unit; no field two-org UAT).

**Closeout (2026-12-23 Omnitech fiscal queue):** No new Scaffold ✅. AC-RET-FISCAL stays External/STUB. Prisma `FiscalSaleQueue` + background drain + receipt completion on own-fiscal pay. Gate/Pilot/`retail.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 Omnitech queue IN_FLIGHT):** Shared kit queue acquire; retail unchanged. AC-RET-FISCAL STUB. Gate/Pilot/`retail.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-10 event token):** No new Scaffold ✅. Production shift open reads only `SATELLITE_EVENT_SERVICE_TOKEN`. No PRD AC sentence for that split. Gate/Pilot/`retail.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 Nest query URL):** No new Scaffold ✅. Handlers that read `requestUrl` or a missing `request` define them. AC rows stay as they are. `retail.yaml` untouched. `era-readiness-matrix` N/A.

**BE deepen (2026-08-17):** Green Scaffold BE wave 2 — `__tests__/ret-pos-negative.spec.ts`, `ret-stock-negative.spec.ts`.  
**Wave 8 (2026-08-18):** AC-RET-FISCAL excluded from Scaffold BE rollup (Hotel INT pattern); stays Scaffold 🟡 / External ⏸.

---

## AC rollup

| AC ID | Intent (PRD) | Scaffold | Pilot-ready | Proof | Notes / COVERAGE |
|-------|--------------|----------|-------------|-------|------------------|
| AC-RET-POS | POS + promos + customer | ✅ | [ ] | `__tests__/ret-pos-negative.spec.ts` | Negative: module gate 403; PAID void / promo / line-void; apparel variant |
| AC-RET-STOCK | Mobile stock / replenishment / SRM | ✅ | [ ] | `__tests__/ret-stock-negative.spec.ts` | Negative: module gate 403; empty write-off lines |
| AC-RET-FISCAL | Offline queue / fiscal KKM / marketplace | 🟡 | [ ] | M8–M10 stubs where applicable | Explicit stub — **excluded from Scaffold BE rollup** (External ⏸; Hotel INT) |
| AC-RET-TENANT | SHARED pool: `organizationId` on ops rows + composite uniques | 🟡 | [ ] | CP-TENANT-01; kit tenant extension; Nest tenant on login/SSO/bridge; `nest-request-tenant` enforce; unit + Postgres `retail-shared-auth-tenant.integration.spec.ts` | **Excluded from Scaffold BE rollup.** Jest + integration on SHARED; still not Scaffold ✅ (no field two-org UAT) |
| AC-RET-RBAC | Configurable role×permission matrix + custom roles (Variant A) | 🟡 | [ ] | `retail-rbac` + `retail-rbac-doors` + page/API inventory + role-name grep; ADR retail-domain-permissions-and-rbac; `/admin/access` entity grid, catalog v2, clone + assign | **Out of BE rollup** until field UAT; do not flip Scaffold ✅ without Pilot evidence |

**Edition / wave rollup (BE only)** = worst(POS, STOCK) → **✅**.  
AC-RET-FISCAL remains 🟡 and is **out of Scaffold BE rollup** until vendor/fiscal modes leave STUB. Do **not** mark FISCAL Scaffold ✅.  
AC-RET-TENANT is 🟡 (Nafta retail placement is SHARED; schema+filter) and stays **out of Scaffold BE rollup** until field isolation UAT.  
AC-RET-RBAC is 🟡 (Variant A landed; field UAT open) and stays **out of Scaffold BE rollup**.  
Do not call this table «product readiness».

### Residual register

| AC | Residual | Severity | Status |
|----|----------|----------|--------|
| AC-RET-FISCAL | Offline queue / live KKM / marketplace | External ⏸ | **Excluded from Scaffold BE rollup** (Wave 8; Hotel INT) |
| AC-RET-TENANT | Live SHARED pool + field isolation UAT | Out of BE rollup | Wave 3 request tenant code; Scaffold ✅ still needs field pass |
| AC-RET-RBAC | Field UAT / SHOW | Out of BE rollup | SCREEN until signoff |

### Negative-path proof index

| Suite | AC |
|-------|----|
| `era-retail-pos/__tests__/ret-pos-negative.spec.ts` | AC-RET-POS |
| `era-retail-pos/__tests__/ret-stock-negative.spec.ts` | AC-RET-STOCK |
| `era-retail-pos/__tests__/retail-rbac.spec.ts` | AC-RET-RBAC |
| `era-retail-pos/__tests__/retail-rbac-doors.spec.ts` | AC-RET-RBAC |
| `era-retail-pos/__tests__/retail-rbac-inventory.spec.ts` | AC-RET-RBAC |
| `era-retail-pos/__tests__/retail-rbac-role-name-grep.spec.ts` | AC-RET-RBAC |
| `era-retail-pos/__tests__/staff-provision.spec.ts` | RET-STAFF-01 (create, STAFF→CASHIER, unknown role, login taken, deactivate) |
| `era-retail-pos/__tests__/auth-login-repeated.spec.ts` | AC-RET-TENANT / UNIFIED-AUTH-01 (post-auth ALS) |
| `era-retail-pos/__tests__/integration/retail-shared-auth-tenant.integration.spec.ts` | AC-RET-TENANT / UNIFIED-AUTH-01 (two-org Postgres, staff cookie on public routes) |
