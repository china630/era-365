# Coverage — shared definitions

Status taxonomy, actor columns, and regeneration notes. Capability rows are in the satellite files in this directory.

# ERA ecosystem — coverage matrix (Doc / API / UI / actors)

Living matrix for **honest readiness** of capabilities (Doc/API/UI × actors). Replaces optimistic DELIVERY-only summaries.

**Product sell/show / pilot:** [`docs/acceptance/`](../acceptance/README.md) Product-Readiness matrices + [`docs/editions/`](../editions/) — see [ERA-Acceptance-Standard](../products/ERA-Acceptance-Standard.md).  
**Engineering API/DELIVERY %:** [READINESS_MATRIX.md](../READINESS_MATRIX.md).

**Related:** [READINESS_MATRIX.md](../READINESS_MATRIX.md) · [NAFTA_DOC_API_UI_AUDIT.md](../NAFTA_DOC_API_UI_AUDIT.md) · [UI_PLAYBOOK_SATELLITES.md](../UI_PLAYBOOK_SATELLITES.md) · [LOCAL_UAT_GAP_CHECKLIST.md](../LOCAL_UAT_GAP_CHECKLIST.md)

**Last updated:** 2026-12-30 (PR #272 round 3 `1982ff2ca`)

---

## Unified staff auth (cross-cutting)

| ID | Capability | Doc | Notes |
|----|------------|-----|-------|
| PLATFORM-AUTH-UNIFIED | SoR orchestrator `users.password_hash`; **`staff_credential_class`**; promotion STAFF→MANAGER needs complex password on every role-assign path (admin PATCH, **`STAFF_PROVISIONED`**, workforce manual grant/reprovision); kit `applyStaffProvisionOrchestratorCredentialSync` + `applyStaffProvisionLocalUser` (**`User.id` = orch UUID** on create) + workforce `assertPlatformStaffReadyForSatelliteRole` before fan-out; session lookup **`User.id` OR `controlPlaneUserId`** until PK SQL per satellite; `STAFF_LOGIN_INVALID_BODY` on login safeParse; **PR #243** industry PK SQL (`migrate-sql-lib.mjs`, CI `unified-auth-migrate-sql.spec.mjs`); README CRM→retail→hotel→F&B; orch workforce **export/remap CLI** from repo root (`auth-user-id-schema.mjs`; Prisma table ids; env `STAFF_MIGRATE_SATELLITE_DATABASE_URL_INDUSTRY_*` then `HOTEL_PMS_*`/…; CSV before apply — **no** rebuild fallback); dry-run `wouldUpdate` counts; **round 3** F&B integration managers `id=controlPlaneUserId` beside post-migrate SQL IT; **round 4** hotel #260 SHARED login/`runInSatelliteTenant` + #243 `staffLoginFailureJsonBody`; CRM #261 tenant bind + same failure body; **round 5** merge master (#263 clinic refresh tenant, #264 auto login, #266 logistics login/refresh); `isPostgresUuidString` + `prismaStaffUserSubOrControlPlane` skips `controlPlaneUserId` OR for legacy CUID `sub`; `forwardSatelliteStaffLogoutToNest` (access+refresh) on industry BFF logout + `check-satellite-bff-logout.spec.mjs` + repo CI `npm run test:bff-logout`; self-contained legacy CUID Postgres IT (`era-fnb-pos`, `era-retail-pos`); clinic refresh #263 direct handler (no optional staff bind on refresh); logistics IT logout refresh replay; **PR #272** shared Redis staff session revocation (`staff-session-revocation`, `STAFF_SESSION_REVOCATION_REDIS_URL`) — distinct sid/jti revoke, TTL floor from max refresh lifetime, access fail-open cooldown + refresh **503** writability probe; Finance extension separate `sid`; BFF refresh + industry `GET /api/auth/session` upstream refresh **503** without cookie clear / not `authenticated:false`; **PR #272 r2** Finance client fail-soft on BFF **503** (`fetch-finance-bff-session`); ERP vs extension logout per ADR §3.2.1; negatives `staff-session-revocation-e2e-round2.spec.mjs`; **r3** `FinRefreshOutcome.unavailable` (`fin-api`/`api-client`/`auth-context` — no retry→401 logout); kit `middleware-edge` API **503** / page defer redirect when refresh transport present; Playwright `finance-session-unavailable-browser` + `retail-session-unavailable-browser`; logout refresh cookie reads fixed; validation → HTTP **400** + `STAFF_CREDENTIAL_ERROR_*`; UI `parseApiError` **az/ru/en**; **PR #233** cutover + idempotent redeploy; **PR #254** kit integration clients (explicit→ALS→bind); MDM grant backfill **CJS** (`docker cp` pre-deploy; `npm run test:mdm-grant-backfill-bundles`); hotel `tsc` excludes ops scripts from image build; tests `staff-provision-deactivate-target`, `shared-integration-client-tenant.contract.test.ts`, `finance-fx-preview.test.ts`, post-migrate IT (`unified-auth-post-migrate.integration.spec.ts`) | [ADR](../adr/unified-auth-and-sessions.md) · [credential runbook](../runbooks/unified-auth-staff-credential-migration.md) · [MDM backfill](../runbooks/mdm-person-access-grant-backfill.md) | AC-* **🟡**; gate/sell/`*.yaml` unchanged |

---

## Status taxonomy

| Status | Meaning | DELIVERY tag |
|--------|---------|--------------|
| **SHIPPED** | Doc + API + UI for declared actor(s) + UAT path without curl | `[x]` |
| **API** | Backend only; operator UI deferred | `[~]` |
| **STUB** | Mock / vendor pending | `[s]` |
| **HEADLESS** | By design (workers, webhooks) | `[h]` + ADR |
| **BLOCKED** | External dependency | `[ ]` + blocker ID |
| **N/A** | Architecture exclusion | omit from denominator |

**Rule:** DELIVERY `[x]` only when status = **SHIPPED** or documented **HEADLESS**. Stub/API rows use `[~]` / `[s]` / `[h]`.

---

## Actor columns

| Column | Who | Examples |
|--------|-----|----------|
| **OpsUI** | Local RBAC staff | `/login`, reception, floor, doctor queue |
| **SatAdmin** | Satellite admin | `/admin/*`, `CLINIC_ADMIN`, `Hotel_Admin` |
| **OrgOwner** | SSO owner | `/workspace`, Home `/` executive block, `BUSINESS_OWNER` |
| **SuperAdmin** | Platform super-admin | Vendor console `platform.era-365.online` short paths (`/billing/*`, `/orgs`, `/mdm/*`, … via `apps/platform-web`); client `app` `/super-admin/*` **redirects** to platform ([ADR platform-console-cutover](../adr/platform-console-cutover.md)); hotel `/admin/import` |

Cell values: **Y** = screen/path exists · **—** = not applicable · **N** = gap

---

## Regeneration

```bash
node scripts/delivery-readiness.mjs          # engineering checkbox %
node scripts/readiness-strict-delivery.mjs   # SHIPPED-only % (excludes [~][s][h])
node scripts/readiness-coverage.mjs          # platform hooks §4
npm run report:ecosystem-readiness           # HTML dashboard (all apps, filters)
```

Interactive report: [ecosystem-readiness-report.html](../ecosystem-readiness-report.html) (open in browser after regen).

Manual rows in this file are authoritative for **actor UI** until `readiness-ui-coverage.mjs` exists.

---
