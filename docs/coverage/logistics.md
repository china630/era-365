# Coverage — logistics

Update **this** file when a logistics capability changes. Index: [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md).

## era-data-hub · FX (reference data)
| ID | Capability | Doc | API | Status | Blocker |
|----|------------|-----|-----|--------|---------|
| LOG-REF-01 | Logistics HS/FX preview via Finance | Y `/customs` | Y | SHIPPED | — |

## Industry satellites · FX (indirect)
| ID | Capability | OpsUI | SatAdmin | Status | Blocker |
|----|------------|-------|----------|--------|---------|
| LG-FX-01 | Logistics FX preview + Finance customs link | Y `/customs` | Y | SHIPPED | accounting in Finance |

## Production calendar (reference data)
| ID | Capability | OpsUI | SatAdmin | OrgOwner | Status | Blocker |
|----|------------|-------|----------|----------|--------|---------|
| LG-CAL-01 | Logistics SLA business-day ETA | Y `/trips/[id]` | Y | — | SHIPPED | `/api/sla/eta` |

## Other industry satellites
### Variant A access matrix (industry satellites)
| ID | Capability | OpsUI | SatAdmin | Status | Notes |
|----|------------|-------|----------|--------|-------|
| LOG-RBAC-01 | Logistics role×permission matrix + custom roles (Variant A): system packages, clone, Reset, assign; page + API grant doors (driver trip list as a grant on both roles, trip complete, settings, access; tracking is session-only; the path token selects the trip) | OpsUI nav by grant | SatAdmin `/admin/access` (`DISPATCHER`) | API | UI class SCREEN; ADR logistics-domain-permissions-and-rbac; AC-LOG-RBAC 🟡; UAT-SMOKE LOG-RBAC-01 open — not SHIPPED. Catalog v2: entity grid. Trips split into read and write; GET uses the read key. A missing screen grant opens `/access-denied`; the session stays. |

## Request-scoped tenant (Nest)

| ID | Capability | Doc | API | Status | Blocker |
|----|------------|-----|-----|--------|---------|
| LOG-TENANT-REQ-01 | Per-request org bind on Nest/Express (`enterLogisticsStaff`, S2S/events, kit routes); SHARED/DEDICATED/unconfigured | [ADR §1.1](../adr/unified-auth-and-sessions.md) | Y Nest + CI | 🟡 | No production SHARED enablement; PIN login N/A; no background workers in repo |

## Unified staff auth

| ID | Capability | Doc | Status | Blocker |
|----|------------|-----|--------|---------|
| UNIFIED-AUTH-01 | Unified staff login + `era_logistics_session` BFF (Orchestrator verify, UUID `sub`) | [ADR](../adr/unified-auth-and-sessions.md) | Y `assignOrganizationUserRole` + CP sync; promotion weak/missing → **400**; login failure `staffLoginFailureJsonBody`; `sso:no-password`; device logout `jti`; kit BFF logout forwards access+refresh; RBAC gate exceptions `/api/auth/refresh`, `/api/support/*`; **#266:** `withLogisticsOptionalStaffHttp` + `runInSatelliteTenant` on login/refresh; `prismaStaffUserSubOrControlPlane` (CUID-safe before PK SQL); Postgres `logistics-shared-auth-tenant.integration.spec.ts` (**12**: refresh, `/api/trips`, logout refresh replay **401**); `check:nest-request-tenant` enforce | Y `/login` + SatAdmin `/admin/access` promote password; policy toast **az/ru/en** | Y workforce provision | Y launcher SSO | — | API | **Actors:** Doc Y · OpsUI Y SCREEN · SatAdmin Y · OrgOwner Y launcher · SuperAdmin —. PR #231; **PR #243** session OR-match / PK SQL CI. Multi-org UAT open; **PR #272:** Redis revocation — BFF refresh + `GET /api/auth/session` **503** no false logged-out; `refresh-permissions` preserves `sid`; **r2** session BFF fail-soft (Finance client in `finance.md`). AC-LOG-AUTH-UNIFIED 🟡 |
