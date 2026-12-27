# Coverage — construction

Update **this** file when a construction capability changes. Index: [`docs/COVERAGE_MATRIX.md`](../COVERAGE_MATRIX.md).

## Production calendar (reference data)
| ID | Capability | OpsUI | SatAdmin | OrgOwner | Status | Blocker |
|----|------------|-------|----------|----------|--------|---------|
| CN-CAL-01 | Construction timesheet calendar norm | Y field-ops | Y | — | SHIPPED | calendar warn on import. Work date and daily-log date are kit `DatePicker`; form values stay `YYYY-MM-DD` |
| CN-CAL-02 | Construction timesheet → CP → Finance | ADR F2 | Y event | — | — | — | — | HEADLESS | Import upserts CP month grid; approve emits `type`; Finance mirror |

## Industry VÖEN preview (platform gateway target; legacy Finance BFF pre-W2)
| ID | Capability | OpsUI | SatAdmin | Status | Blocker |
|----|------------|-------|----------|--------|---------|
| CN-VOEN-01 | Construction subcontractor VÖEN | Y | Y | SHIPPED | — |

## Other industry satellites
### Variant A access matrix (industry satellites)
| ID | Capability | OpsUI | SatAdmin | Status | Notes |
|----|------------|-------|----------|--------|-------|
| CN-RBAC-01 | Construction role×permission matrix + custom roles (Variant A): system packages, clone, Reset, assign; page + API grant doors (act approve as a grant, settings, access) | OpsUI nav by grant | SatAdmin `/admin/access` (`PROJECT_MANAGER`) | API | UI class SCREEN; ADR construction-domain-permissions-and-rbac; AC-CON-RBAC 🟡; UAT-SMOKE CN-RBAC-01 open — not SHIPPED. Catalog v2: entity grid. Project, BOQ, daily log, punch list, gantt, requisitions, CDE, and claims split into read and write; GET uses the read key. A missing screen grant opens `/access-denied`; the session stays. |

## Unified staff auth

| ID | Capability | Doc | Status | Blocker |
|----|------------|-----|--------|---------|
| UNIFIED-AUTH-01 | Unified staff login + `era_construction_session` BFF (Orchestrator verify, UUID `sub`) | [ADR](../adr/unified-auth-and-sessions.md) | Y PR #231 orch identifier + alternate hashes; migration **Prisma-derived** staff read (`98e37cac9`); Nest + BFF (`verifySatelliteSession` on GET /api/auth/session); `STAFF_SESSION_SERVICE_KEY` → `era_<service>_session`; `control_plane_user_id` + `session_version` migration; PR5 (#230) `nest/support-bff-config` → `industry_construction` on `/api/support/*path` | Y `/login` (`loginId`) + `/sso/callback` + header support | — | Y launcher SSO | — | API | PR #231 login/PIN restore. PR #227 + re-audit (`efb227011`): cookie chain, loaders, `/api/auth/me` + refresh-permissions `OR controlPlaneUserId|id`; Next `instrumentation*` → `sat-bff-config` (RSC cookies); kit `auth/cookie-header`; merge `master`. `e2e/unified-auth/` + kit negatives; multi-org UAT open; guest/agency/buyer/portal untouched; not SHIPPED |
