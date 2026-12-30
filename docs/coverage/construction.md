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
| UNIFIED-AUTH-01 | Unified staff login + `era_construction_session` BFF (Orchestrator verify, UUID `sub`) | [ADR](../adr/unified-auth-and-sessions.md) | Y `assignOrganizationUserRole` + CP sync; promotion errors → **400** + stable `code`; `sso:no-password`; device logout `jti`; **PR8:** per-request Nest tenant (`withStaffTenant` / `runInSatelliteTenant`); optional staff bind skips route-grant on public/auth; `check:nest-request-tenant` **enforce**; Postgres `construction-shared-auth-tenant.integration.spec.ts` (**8**, refresh→`/api/auth/me` with `sub` in refresh payload); CI `construction-integration.yml` | Y `/login` + SatAdmin `/admin/access` promote password; policy toast **az/ru/en** | Y role assign API | Y launcher SSO | — | API | **Actors:** Doc Y · OpsUI Y SCREEN · SatAdmin Y · OrgOwner Y launcher · SuperAdmin —. PR #231 `df8c917df` `staff-provision` promotion gate; `f2c7c3eec` admin paths. Multi-org UAT open; not SHIPPED |
