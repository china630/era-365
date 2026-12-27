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

## Unified staff auth

| ID | Capability | Doc | Status | Blocker |
|----|------------|-----|--------|---------|
| UNIFIED-AUTH-01 | Unified staff login + `era_logistics_session` BFF (Orchestrator verify, UUID `sub`) | [ADR](../adr/unified-auth-and-sessions.md) | Y PR #231 orch identifier + alternate hashes; migration **Prisma-derived** staff read (`98e37cac9`); Nest + BFF (`verifySatelliteSession` on GET /api/auth/session); `STAFF_SESSION_SERVICE_KEY` → `era_<service>_session`; `control_plane_user_id` + `session_version` migration; PR5 (#230) `nest/support-bff-config` → `industry_logistics` on `/api/support/*path` | Y `/login` (`loginId`) + `/sso/callback` + header support | — | Y launcher SSO | — | API | PR #231 login/PIN restore. PR #227 + re-audit (`efb227011`): cookie chain, loaders, `/api/auth/me` + refresh-permissions `OR controlPlaneUserId|id`; Next `instrumentation*` → `sat-bff-config` (RSC cookies); kit `auth/cookie-header`; merge `master`. `e2e/unified-auth/` + kit negatives; multi-org UAT open; guest/agency/buyer/portal untouched; not SHIPPED |
