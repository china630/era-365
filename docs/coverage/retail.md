# Coverage — retail

Update **this** file when a retail capability changes. Index: [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md).

## era-retail-pos (highlights)

| ID | Capability | OpsUI | Status | Blocker |
|----|------------|-------|--------|---------|
| RET-01 | Nafta cutover stock-cards import | Y `/admin/import` | API | READY #33; UAT-SMOKE UI open — not SHIPPED. **2026-11-26** Nest import handler defines `requestUrl`. Stays API. |
| RET-RBAC-01 | Role×permission matrix + custom roles (Variant A): system packages, clone, Reset, assign; page + API grant doors (void, import) | OpsUI nav by grant; SatAdmin `/admin/access` (`OUTLET_ADMIN`) | API | UI class SCREEN; ADR retail-domain-permissions-and-rbac; AC-RET-RBAC 🟡; UAT-SMOKE RET-RBAC-01 open — not SHIPPED. Catalog v2: entity grid. Links stay on `admin:settings`. Marketplace is `admin:marketplace`, copied once from settings. A missing screen grant opens `/access-denied`; the session stays. |
| RET-STAFF-01 | CP `STAFF_PROVISIONED` → retail cashier login (`cpEmploymentId`); uncheck or module disconnect → `STAFF_DEACTIVATED` | SatAdmin Hesablar `/settings/users`, `/admin/access`, `/settings/logins` | API | OrgOwner card Giriş hüquqları checkbox; UAT-SMOKE not run — not SHIPPED |
| RET-ACCT-01 | Hesablar: users, access matrix, login journal | SatAdmin those three screens | API | Nav group; login journal writes on `/api/auth/login`; not SHIPPED |

**Fiscal metadata (2026-12-22):** receipts store additive `fiscalMetadata` beside `fiscalNumber`. Own-fiscal return passes stored ids + lines into kit `refund`. **2026-12-23** Prisma `FiscalSaleQueue` + background drain + receipt completion back-fill on own-fiscal pay. Live Omnitech stays VENDOR/STUB until field cert. No new coverage ID. AC-RET-FISCAL stays External.

---

## Unified staff auth

| ID | Capability | Doc | Status | Blocker |
|----|------------|-----|--------|---------|
| UNIFIED-AUTH-01 | Unified staff login + `era_retail_session` BFF (Orchestrator verify, UUID `sub`) | [ADR](../adr/unified-auth-and-sessions.md) | Y `patchOrganizationUser` + CP sync before role PATCH; promotion weak/missing → **400** (`describeStaffCredentialRouteError`); Nest create/PATCH audit via `nestExpressAuditWebRequest` (no 500 after success); `sso:no-password`; device logout `jti` | Y `/login` + `/settings/users` + `/admin/access` promotion password **az/ru/en**; API errors → kit policy toast | Y SatAdmin user create/role PATCH (`RET-STAFF-01`) | Y launcher SSO | — | API | **Actors:** Doc Y · OpsUI Y SCREEN · SatAdmin Y · OrgOwner Y launcher · SuperAdmin —. PR #231 `df8c917df` `staff-provision` CP sync on role change; `f2c7c3eec` admin audit. Negatives: `staff-provision.spec.ts`, `retail-admin-audit-route-error.spec.ts`. **PR #243:** create PK=orch UUID; session transition OR-match; login **400**; `staff-session-lookup.test`. **PR #243 r2:** `permissionsForUserId` OR + prod PK SQL; jest subpath `auth/prisma-staff-sub-where`. **PR #243 r4:** Prisma-accurate PK SQL regen + CI apply test. **PR #243 NO-GO `c3c16d08a`:** DEACTIVATE stale `satelliteUserId` → `cpEmploymentId` fallback (kit). Multi-org UAT open; not SHIPPED |
