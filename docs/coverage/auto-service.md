# Coverage — auto-service

Update **this** file when a auto-service capability changes. Index: [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md).

## Production calendar (reference data)
| ID | Capability | OpsUI | SatAdmin | OrgOwner | Status | Blocker |
|----|------------|-------|----------|----------|--------|---------|
| AS-CAL-01 | Auto appointment working days | Y `/appointments` | Y | — | SHIPPED | calendar snap + cron |

**Fiscal metadata (2026-12-22):** B2C cash/card work-order pay stores additive `fiscalMetadata` beside `fiscalNumber`. No fiscal refund/void path. **2026-12-23** Prisma `FiscalSaleQueue` + background drain + work-order completion back-fill on pay. Live Omnitech stays VENDOR/STUB until field cert. No new coverage ID.

## Industry VÖEN preview (platform gateway target; legacy Finance BFF pre-W2)
| ID | Capability | OpsUI | SatAdmin | Status | Blocker |
|----|------------|-------|----------|--------|---------|
| AS-VOEN-01 | Auto work-order corporate VÖEN | Y | Y | SHIPPED | — |

## Other industry satellites
### Variant A access matrix (industry satellites)
| ID | Capability | OpsUI | SatAdmin | Status | Notes |
|----|------------|-------|----------|--------|-------|
| AS-RBAC-01 | Auto role×permission matrix + custom roles (Variant A): system packages, clone, Reset, assign; page + API grant doors (settings, access; cron stays on its secret) | OpsUI nav by grant | SatAdmin `/admin/access` (`STO_MANAGER`) | API | UI class SCREEN; ADR auto-domain-permissions-and-rbac; AC-AUT-RBAC 🟡; UAT-SMOKE AS-RBAC-01 open — not SHIPPED. Catalog v2: entity grid. Work orders, appointments, vehicles, parts, tools, and the bay calendar split into read and write; GET uses the read key. A missing screen grant opens `/access-denied`; the session stays. |

## Unified staff auth

| ID | Capability | Doc | Status | Blocker |
|----|------------|-----|--------|---------|
| UNIFIED-AUTH-01 | Unified staff login + `era_auto_service_session` BFF (Orchestrator verify, UUID `sub`) | [ADR](../adr/unified-auth-and-sessions.md) | Y `assignOrganizationUserRole` on generated PATCH; CP sync; promotion errors → **400**; login failure `staffLoginFailureJsonBody`; `sso:no-password`; device logout `jti`; kit BFF logout forwards access+refresh; **SHARED PR9 (#264):** `runInSatelliteTenant` on password login + SSO; optional staff bind without route-grant; Postgres `auto-shared-auth-tenant.integration.spec.ts`; CI `auto-service-integration.yml`; **PR #243** session OR / PK SQL CI | Y `/login` + SatAdmin `/admin/access` promote password; policy toast **az/ru/en** | Y workforce provision | Y launcher SSO | — | API | **Actors:** Doc Y · OpsUI Y SCREEN · SatAdmin Y · OrgOwner Y launcher · SuperAdmin —. PR #231. Multi-org UAT open; **PR #272:** Redis revocation — BFF refresh + `GET /api/auth/session` **503** no false logged-out; `refresh-permissions` preserves `sid`; **r2** session BFF fail-soft (Finance client in `finance.md`). AC-AUTO-AUTH-UNIFIED 🟡 |

## Request-scoped tenant (SHARED)

| ID | Capability | Doc | Status | Blocker |
|----|------------|-----|--------|---------|
| AS-TENANT-01 | Per-request Nest tenant bind (SHARED cleared process bind) | [ADR](../adr/unified-auth-and-sessions.md) §1.1 | Y `nest/bridge.ts` strict `runWithAutoTenant` (fail closed); no session-swallow; `withAutoPublicHttp` / `withAutoOptionalStaffHttp`; fiscal queue drain awaited ALS; cron `runCronForEachTenant` + pool `industry_auto_service`; `check:nest-request-tenant` **enforce** (+ fiscal `backgroundJobs`); Postgres integration **10** cases; unconfigured topology preserved (no invented org) | — | — | — | — | API | **Actors:** Doc Y · API HEADLESS · OpsUI — · SatAdmin — · OrgOwner — · SuperAdmin —. Production SHARED mode not enabled; DEDICATED / unconfigured behaviour unchanged except authenticated staff without `organizationId` now **401**. |
