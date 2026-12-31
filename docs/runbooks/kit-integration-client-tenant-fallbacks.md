# Kit integration clients — org resolution and fallbacks

**Context:** ADR [unified-auth-and-sessions.md](../adr/unified-auth-and-sessions.md) §1.1.

## Resolution order (all integration HTTP clients)

1. **Explicit per-call** `organizationId` / body field / script flag  
2. **Request ALS** — `peekSatelliteRequestOrganizationId()` (staff session, refresh JWT org, S2S `runWithSatelliteTenant`, cron per-org, DEDICATED Nest middleware)

**PR15:** no process-bind fallback on integration clients. Off-request scripts on single-org installs wrap with `runInSingleOrganizationTenant`.

`financeFxPreview` uses explicit / ALS only.

## Pre-deploy: MDM grants

See [mdm-person-access-grant-backfill.md](./mdm-person-access-grant-backfill.md). Required on SHARED hotel/clinic **before** kit PR #254 serves traffic (`docker cp` into **current** container — [runbook](./mdm-person-access-grant-backfill.md)).

## Root cause: missing PersonAccessGrant

MDM `resolvePersonIdentity` upserts grants only when `organizationId` is on the resolve body. Legacy satellite paths linked guests/patients without org in SHARED (cleared process bind) → grant never created. New links: resolve body includes `organizationId` when org resolves from (1) or (2); orchestrator upserts `PersonAccessGrant` server-side.

## Workforce policy (clinic practitioners)

When orchestrator workforce hire mode is **`cp_workforce`** (`fetchWorkforcePolicy` → `hireMode=cp_workforce`), clinic **admin practitioner** API behavior:

| Route | Before (local hire) | With CP workforce active |
|-------|---------------------|---------------------------|
| `PATCH /api/admin/practitioners/:id` | Full catalog edit | **Ops-only** fields (`specialty`, `defaultSlotMinutes`, `staffKind`) editable for provisioned rows (unprovisioned PATCH was rejected before); identity via CP |
| `DELETE /api/admin/practitioners/:id` | Local delete | **403** — deactivate via Workspace → Workforce (`WORKFORCE_DEACTIVATE_VIA_CP`) |

Policy fetch uses the same org resolution order; requires request tenant in SHARED (clinic port PR3).

## Production calendar (not enabled in prod yet)

Orchestrator catalog calendar reads are **gated** by `ERA_PRODUCTION_CALENDAR_VIA_ORCH` (default **off**). See [production-calendar-ecosystem.md](../adr/production-calendar-ecosystem.md). Hotel HK ƏG accrual, auto-BAR demand premiums, and laundry calendar-closed days keep **Sat/Sun fallback** until owner opts in.

## Callers to pass explicit org (scripts)

| Satellite | Path | Client API | Notes for port PR |
|-----------|------|------------|-------------------|
| era-hotel-pms | `prisma/scripts/backfill-global-person-id.ts` | `linkPersonIdentity` | Prefer `scripts/ops/backfill-guest-mdm.ts` + grant backfill |
| era-clinic | `src/lib/workforce-policy.ts` → admin | `fetchWorkforcePolicy` | Staff ALS (clinic PR3) |
| era-clinic | `src/domain/icd/icd-sync.service.ts` | `platformCatalogGet` | Request tenant (clinic PR3) |
| Industry pay flows | `*/nest/**/pay*` | `fiscalizeForSatellite` | Nest bridge (hotel PR5, …) |

## Tests

- Kit: `shared-integration-client-tenant.contract.test.ts`, `person-identity-access-grant.test.ts`, `calendar-production-gate.test.ts`
- F&B reference: `era-fnb-pos/__tests__/fnb-shared-auth-tenant-flow.spec.ts`