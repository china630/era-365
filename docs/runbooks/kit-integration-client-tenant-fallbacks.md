# Kit integration clients — process bind fallbacks (port tracker)

**Context:** ADR [unified-auth-and-sessions.md](../adr/unified-auth-and-sessions.md) §1.1. Kit clients `fetchWorkforcePolicy`, MDM `resolvePersonIdentity` / `linkPersonIdentity` / `getPersonOpsProfile`, `platformCatalogGet` / `platformFxConvert`, and `fiscalizeForSatellite` read **`peekSatelliteRequestOrganizationId()` first**. When ALS is empty they still fall back to the **process org bind** (or env) so DEDICATED installs and legacy scripts keep working.

**Goal of satellite port PRs:** every production path runs inside `runWithSatelliteTenant` / strict bridge wrappers; fallbacks below should shrink to explicit `organizationId` arguments on jobs/scripts only.

## Callers still relying on process bind today

| Satellite | Path | Client API | Notes for port PR |
|-----------|------|------------|-------------------|
| era-hotel-pms | `prisma/scripts/backfill-global-person-id.ts` | `linkPersonIdentity` | DEDICATED script; pass `organizationId` in input or wrap with `runWithSatelliteTenant` per org (prefer `scripts/ops/backfill-guest-mdm.ts` pattern). |
| era-clinic | `src/lib/workforce-policy.ts` → admin controllers | `fetchWorkforcePolicy` | Requires staff/session ALS (`withClinicStaff`); clinic PR3 bridge/guard. |
| era-clinic | `src/domain/icd/icd-sync.service.ts` | `platformCatalogGet` | Admin ICD sync; must run under request tenant (clinic PR3). |
| Industry pay flows | `*/nest/**/pay*.ts`, hotel folio settle/deposit | `fiscalizeForSatellite` | Nest bridge must bind tenant before pay (hotel PR5, retail PR6, …). |
| era-hotel-pms | import adapters / `upsert-guest` | `resolvePersonIdentity` | Usually under hotel staff tenant; verify bridge on port. |
| Cron / queue | fiscal sale queue drain, ICD sync cron | fiscal / catalog | Pass org from row or `runCronForEachTenant` ALS (already standard in clinic/F&B). |

## Tests

- Kit: `packages/satellite-kit/src/integration/shared-integration-client-tenant.contract.test.ts`
- F&B reference: `era-fnb-pos/__tests__/fnb-shared-auth-tenant-flow.spec.ts` and Postgres integration spec.