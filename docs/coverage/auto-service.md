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
| UNIFIED-AUTH-01 | Unified staff login + `era_auto_service_session` BFF (Orchestrator verify, UUID `sub`) | [ADR](../adr/unified-auth-and-sessions.md) | Y PR #231 orch identifier + alternate hashes; migration **Prisma-derived** staff read (`98e37cac9`); Nest + BFF (`verifySatelliteSession` on GET /api/auth/session); `STAFF_SESSION_SERVICE_KEY` → `era_<service>_session`; `control_plane_user_id` + `session_version` migration; PR5 (#230) `nest/support-bff-config` → `industry_auto_service` on `/api/support/*path` | Y `/login` (`loginId`) + `/sso/callback` + header support | — | Y launcher SSO | — | API | PR #231 login/PIN restore. PR #227 + re-audit (`efb227011`): cookie chain, loaders, `/api/auth/me` + refresh-permissions `OR controlPlaneUserId|id`; Next `instrumentation*` → `sat-bff-config` (RSC cookies); kit `auth/cookie-header`; merge `master`. `e2e/unified-auth/` + kit negatives; multi-org UAT open; guest/agency/buyer/portal untouched; not SHIPPED |
