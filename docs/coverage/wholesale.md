# Coverage — wholesale

Update **this** file when a wholesale capability changes. Index: [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md).

## Industry satellites · FX (indirect)
| ID | Capability | OpsUI | SatAdmin | Status | Blocker |
|----|------------|-------|----------|--------|---------|
| WS-FX-01 | Wholesale import PO foreign currency | Y `/admin/import-orders` | Y | SHIPPED | — |

## Production calendar (reference data)
| ID | Capability | OpsUI | SatAdmin | OrgOwner | Status | Blocker |
|----|------------|-------|----------|----------|--------|---------|
| WS-CAL-01 | Wholesale payment terms business days | — | Y | — | SHIPPED | `/admin/import-orders` |

**Fiscal metadata (2026-12-22):** counter cash/card pay stores additive `fiscalMetadata` beside `fiscalNumber`. No fiscal refund/void path. **2026-12-23** Prisma `FiscalSaleQueue` + background drain + order completion back-fill on counter pay. Live Omnitech stays VENDOR/STUB until field cert. No new coverage ID.

## Industry VÖEN preview (platform gateway target; legacy Finance BFF pre-W2)
| ID | Capability | OpsUI | SatAdmin | Status | Blocker |
|----|------------|-------|----------|--------|---------|
| WS-VOEN-01 | Wholesale import PO supplier VÖEN | Y | Y | SHIPPED | — |

## Other industry satellites
### Variant A access matrix (industry satellites)
| ID | Capability | OpsUI | SatAdmin | Status | Notes |
|----|------------|-------|----------|--------|-------|
| WS-RBAC-01 | Wholesale role×permission matrix + custom roles (Variant A): system packages, clone, Reset, assign; page + API grant doors (import orders, settings, access) | OpsUI nav by grant | SatAdmin `/admin/access` (`WHOLESALE_MANAGER`) | API | UI class SCREEN; ADR wholesale-domain-permissions-and-rbac; AC-WHS-RBAC 🟡; UAT-SMOKE WS-RBAC-01 open — not SHIPPED. Catalog v2: entity grid. Orders, pick lists, and waves split into read and write; GET uses the read key. A missing screen grant opens `/access-denied`; the session stays. |

## Unified staff auth

| ID | Capability | Doc | Status | Blocker |
|----|------------|-----|--------|---------|
| UNIFIED-AUTH-01 | Unified staff login + `era_wholesale_session` BFF (Orchestrator verify, UUID `sub`) | [ADR](../adr/unified-auth-and-sessions.md) | Y PR #231 orch identifier + alternate hashes; migration **Prisma-derived** staff read (`98e37cac9`); Nest + BFF (`verifySatelliteSession` on GET /api/auth/session); `STAFF_SESSION_SERVICE_KEY` → `era_<service>_session`; `control_plane_user_id` + `session_version` migration; PR5 (#230) `nest/support-bff-config` → `industry_wholesale` on `/api/support/*path` | Y `/login` (`loginId`) + `/sso/callback` + header support | — | Y launcher SSO | — | API | PR #231 login/PIN restore. PR #227 + re-audit (`efb227011`): cookie chain, loaders, `/api/auth/me` + refresh-permissions `OR controlPlaneUserId|id`; Next `instrumentation*` → `sat-bff-config` (RSC cookies); kit `auth/cookie-header`; merge `master`. `e2e/unified-auth/` + kit negatives; multi-org UAT open; guest/agency/buyer/portal untouched; not SHIPPED |
