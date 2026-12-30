# Coverage — shared definitions

Status taxonomy, actor columns, and regeneration notes. Capability rows are in the satellite files in this directory.

# ERA ecosystem — coverage matrix (Doc / API / UI / actors)

Living matrix for **honest readiness** of capabilities (Doc/API/UI × actors). Replaces optimistic DELIVERY-only summaries.

**Product sell/show / pilot:** [`docs/acceptance/`](../acceptance/README.md) Product-Readiness matrices + [`docs/editions/`](../editions/) — see [ERA-Acceptance-Standard](../products/ERA-Acceptance-Standard.md).  
**Engineering API/DELIVERY %:** [READINESS_MATRIX.md](../READINESS_MATRIX.md).

**Related:** [READINESS_MATRIX.md](../READINESS_MATRIX.md) · [NAFTA_DOC_API_UI_AUDIT.md](../NAFTA_DOC_API_UI_AUDIT.md) · [UI_PLAYBOOK_SATELLITES.md](../UI_PLAYBOOK_SATELLITES.md) · [LOCAL_UAT_GAP_CHECKLIST.md](../LOCAL_UAT_GAP_CHECKLIST.md)

**Last updated:** 2026-12-27

---

## Unified staff auth (cross-cutting)

| ID | Capability | Doc | Notes |
|----|------------|-----|-------|
| PLATFORM-AUTH-UNIFIED | SoR orchestrator `users.password_hash`; **`staff_credential_class`**; promotion STAFF→MANAGER needs complex password on every role-assign path (admin PATCH, **`STAFF_PROVISIONED`**, workforce manual grant/reprovision); kit `applyStaffProvisionOrchestratorCredentialSync` + workforce `assertPlatformStaffReadyForSatelliteRole` before fan-out; validation → HTTP **400** + `STAFF_CREDENTIAL_ERROR_*` (`staff-credential-policy`, `describeStaffCredentialRouteError`); UI `parseApiError` manager-policy text **az/ru/en**; Nest audit `nestExpressAuditWebRequest`; Finance `auth.organizationIdLabel`; F&B PIN after terminal (ADR); **PR #233** cutover bundle + **idempotent redeploy** (skip import-labeled rows; pending cross-satellite LOGIN/PHONE preflight); kit integration clients (explicit → ALS → process bind); `financeFxPreview` request-org only; MDM grant backfill **CJS** (`docker cp` pre-deploy; `pg` from `/packages/satellite-kit/node_modules`; `--verify-complete` → `total_missing_grant=0 errors=0` before kit deploy); calendar ALS-only orch gate (`ERA_PRODUCTION_CALENDAR_VIA_ORCH` default off); tests `shared-integration-client-tenant.contract.test.ts`, `finance-fx-preview.test.ts`, grant/calendar gates, `npm run test:mdm-grant-backfill-bundles` ([runbooks](../runbooks/kit-integration-client-tenant-fallbacks.md), [MDM backfill](../runbooks/mdm-person-access-grant-backfill.md)) | [ADR](../adr/unified-auth-and-sessions.md) · [runbook](../runbooks/unified-auth-staff-credential-migration.md) | AC-* **🟡**; gate/sell/`*.yaml` unchanged |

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
