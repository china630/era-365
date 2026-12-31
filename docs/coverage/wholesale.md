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

## Request-scoped tenant (Nest)

| ID | Capability | Doc | API | Status | Blocker |
|----|------------|-----|-----|--------|---------|
| WS-TENANT-REQ-01 | Per-request org bind on Nest/Express (`enterWholesaleStaff`, S2S/events, kit routes); SHARED/DEDICATED/unconfigured; fiscal sale queue drain; support BFF staff proxy; session load **500** / billing **402** without list retry | [ADR §1.1](../adr/unified-auth-and-sessions.md) | Y `nest/bridge.ts` strict ALS; `era-wholesale.json` enforce; Postgres **16** cases `wholesale-shared-auth-tenant.integration.spec.ts`; CI `wholesale-integration.yml` migrates `WHOLESALE_INTEGRATION_DATABASE_URL` (`jest.integration.global-setup.cjs`) | 🟡 | **Actors:** Doc Y · API HEADLESS · OpsUI — · SatAdmin — · OrgOwner — · SuperAdmin —. PR #268 PR11 + **PR #287** `ca83cface`: pool `industry_wholesale`; fiscal drain orch list + ALS; `fiscal-pool-satellite-keys.test.ts`; no prod SHARED. refresh `sub` → kit PR #243 |

## Unified staff auth

| ID | Capability | Doc | Status | Blocker |
|----|------------|-----|--------|---------|
| UNIFIED-AUTH-01 | Unified staff login + `era_wholesale_session` BFF (Orchestrator verify, UUID `sub`) | [ADR](../adr/unified-auth-and-sessions.md) | Y `assignOrganizationUserRole` on generated PATCH; CP sync; promotion errors → **400**; `sso:no-password`; device logout `jti`; kit BFF logout forwards access+refresh; **PR11:** optional staff bind without route-grant (`getSatelliteSessionForOptionalTenantBind`); two-org Postgres integration + CI (login/SSO/refresh/events/workforce/isolation); `staffLoginFailureJsonBody` + `prismaStaffUserSubOrControlPlane` on login/refresh | Y `/login` + SatAdmin `/admin/access` promote password; policy toast **az/ru/en** | Y workforce provision | Y launcher SSO | — | API | **Actors:** Doc Y · OpsUI Y SCREEN · SatAdmin Y · OrgOwner Y launcher · SuperAdmin —. PR #243 PK/session OR-match. **PR #272:** Redis revocation — BFF session **503** fail-soft. Multi-org field UAT open; not SHIPPED |
