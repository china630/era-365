# Coverage — retail

Update **this** file when a retail capability changes. Index: [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md).

## era-retail-pos (highlights)

| ID | Capability | OpsUI | Status | Blocker |
|----|------------|-------|--------|---------|
| RET-01 | Nafta cutover stock-cards import | Y `/admin/import` | API | READY #33; UAT-SMOKE UI open — not SHIPPED. **2026-11-26** Nest import handler defines `requestUrl`. Stays API. |
| RET-RBAC-01 | Role×permission matrix + custom roles (Variant A): system packages, clone, Reset, assign; page + API grant doors (void, import) | OpsUI nav by grant; SatAdmin `/admin/access` (`OUTLET_ADMIN`) | API | UI class SCREEN; ADR retail-domain-permissions-and-rbac; AC-RET-RBAC 🟡; UAT-SMOKE RET-RBAC-01 open — not SHIPPED. Catalog v2: entity grid. Links stay on `admin:settings`. Marketplace is `admin:marketplace`, copied once from settings. A missing screen grant opens `/access-denied`; the session stays. |
| RET-STAFF-01 | CP `STAFF_PROVISIONED` → retail cashier login (`cpEmploymentId`); uncheck or module disconnect → `STAFF_DEACTIVATED` | SatAdmin Hesablar `/settings/users`, `/admin/access`, `/settings/logins` | API | OrgOwner card Giriş hüquqları checkbox; UAT-SMOKE not run — not SHIPPED |
| RET-ACCT-01 | Hesablar: users, access matrix, login journal | SatAdmin those three screens | API | Nav group; login journal writes on `/api/auth/login`; not SHIPPED |

**Fiscal metadata (2026-12-22):** receipts store additive `fiscalMetadata` beside `fiscalNumber`. Own-fiscal return passes stored ids + lines into kit `refund`. **2026-12-23** Prisma `FiscalSaleQueue` + background drain + receipt completion back-fill on own-fiscal pay. **2026-12-31 PR #287** pool key `industry_retail`; per-org backlog inside tenant ALS. Live Omnitech stays VENDOR/STUB until field cert. No new coverage ID. AC-RET-FISCAL stays External.

---

## Unified staff auth

| ID | Capability | Doc | Status | Blocker |
|----|------------|-----|--------|---------|
| UNIFIED-AUTH-01 | Unified staff login + `era_retail_session` BFF (Orchestrator verify, UUID `sub`) | [ADR](../adr/unified-auth-and-sessions.md) §1.1 | Y CP sync / promotion **400**; Nest audit; **PR #259** SHARED Nest tenant (`runInSatelliteTenant` post-login; `skipApiRouteGrant`; `era-retail-pos.json` **enforce**); refresh canonical `controlPlaneUserId ?? id` + JWT `sub` (`prismaStaffUserSubOrControlPlane`); **PR #243** PK SQL + OR-match until migrated; kit BFF logout forwards access+refresh; **PR #243 r5** CUID-safe `prismaStaffUserSubOrControlPlane`; **r6** self-contained `legacy-cuid-user-lookup.integration.spec.ts` (full IT **7/7** on isolated Postgres) | Y `/login` + SatAdmin promotion **az/ru/en** | Y SatAdmin users/access (`RET-STAFF-01`) | Y launcher SSO | — | API | **Actors:** Doc Y · OpsUI Y SCREEN · SatAdmin Y · OrgOwner Y launcher · SuperAdmin —. Negatives: `staff-provision.spec.ts`, `retail-admin-audit-route-error.spec.ts`, `auth-login-repeated.spec.ts`, `retail-shared-auth-tenant-flow.spec.ts`, `retail-shared-auth-tenant.integration.spec.ts`, `pms-bridge-in-house-headers.spec.ts`. Field multi-org UAT open; not SHIPPED. **PR #272:** Redis revocation — BFF refresh + `GET /api/auth/session` **503** no false logged-out; `refresh-permissions` preserves `sid`; **r2** Postgres+Redis IT `Redis logout revokes refresh replay` (`era_retail_r2`); **r3** kit `middleware-edge` fail-soft + Playwright `retail-session-unavailable-browser.spec.mjs` |
