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
| UNIFIED-AUTH-01 | Unified staff login + `era_wholesale_session` BFF (Orchestrator verify, UUID `sub`) | [ADR](../adr/unified-auth-and-sessions.md) | Y `assignOrganizationUserRole` on generated PATCH; CP sync; promotion errors → **400**; `sso:no-password`; device logout `jti`; kit BFF logout forwards access+refresh | Y `/login` + SatAdmin `/admin/access` promote password; policy toast **az/ru/en** | Y workforce provision | Y launcher SSO | — | API | **Actors:** Doc Y · OpsUI Y SCREEN · SatAdmin Y · OrgOwner Y launcher · SuperAdmin —. PR #231 `f2c7c3eec`. **PR #243:** create PK=orch UUID; session OR-match; login **400**; `staff-session-lookup.test`. **PR #243 r2:** prod PK SQL; `permissionsForUserId` OR. **PR #243 r4:** Prisma-accurate PK SQL regen + CI apply test. Multi-org UAT open; not SHIPPED. **PR #272:** Redis revocation — BFF refresh + `GET /api/auth/session` **503** no false logged-out; `refresh-permissions` preserves `sid`; **r2** session BFF fail-soft (Finance client in `finance.md`) |
