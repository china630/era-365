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
| UNIFIED-AUTH-01 | Unified staff login + `era_retail_session` BFF (Orchestrator verify, UUID `sub`) | [ADR](../adr/unified-auth-and-sessions.md) | Y orch identifier verify; local user create → CP **`pushStaffPasswordHashToControlPlane`** (`98e37cac9`); Nest + BFF (`verifySatelliteSession` on GET /api/auth/session); `STAFF_SESSION_SERVICE_KEY` → `era_<service>_session`; `control_plane_user_id` + `session_version` migration; PR5 `nest/support-bff-config` → `industry_retail` live staff gate on `/api/support` | Y `/login` (`loginId`) + `/sso/callback` + header support | — | Y launcher SSO | — | API | PR #231 login/PIN restore. PR #227 + re-audit (`efb227011`): cookie chain, loaders, `/api/auth/me` + refresh-permissions `OR controlPlaneUserId|id`; Next `instrumentation*` → `sat-bff-config` (RSC cookies); kit `auth/cookie-header`; merge `master`. `e2e/unified-auth/` + kit negatives; multi-org UAT open; guest/agency/buyer/portal untouched; not SHIPPED |
