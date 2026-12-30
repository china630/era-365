# Coverage — shared definitions

Status taxonomy, actor columns, and regeneration notes. Capability rows are in the satellite files in this directory.

# ERA ecosystem — coverage matrix (Doc / API / UI / actors)

Living matrix for **honest readiness** of capabilities (Doc/API/UI × actors). Replaces optimistic DELIVERY-only summaries.

**Product sell/show / pilot:** [`docs/acceptance/`](../acceptance/README.md) Product-Readiness matrices + [`docs/editions/`](../editions/) — see [ERA-Acceptance-Standard](../products/ERA-Acceptance-Standard.md).  
**Engineering API/DELIVERY %:** [READINESS_MATRIX.md](../READINESS_MATRIX.md).

**Related:** [READINESS_MATRIX.md](../READINESS_MATRIX.md) · [NAFTA_DOC_API_UI_AUDIT.md](../NAFTA_DOC_API_UI_AUDIT.md) · [UI_PLAYBOOK_SATELLITES.md](../UI_PLAYBOOK_SATELLITES.md) · [LOCAL_UAT_GAP_CHECKLIST.md](../LOCAL_UAT_GAP_CHECKLIST.md)

**Last updated:** 2026-12-29

---

## Unified staff auth (cross-cutting)

| ID | Capability | Doc | Notes |
|----|------------|-----|-------|
| PLATFORM-AUTH-UNIFIED | SoR orchestrator `users.password_hash`; **`staff_credential_class`**; promotion STAFF→MANAGER needs complex password on every role-assign path (admin PATCH, **`STAFF_PROVISIONED`**, workforce manual grant/reprovision); kit `applyStaffProvisionOrchestratorCredentialSync` + `applyStaffProvisionLocalUser` ( **`User.id` = orch UUID** on create); `STAFF_LOGIN_INVALID_BODY` on login safeParse; session lookup by **`User.id` OR `controlPlaneUserId`** until per-satellite PK migration (then follow-up PR drops OR); `existingControlPlaneUserIdForProvision` + CP upsert on legacy reprovision (no cuid as orch id); jest-safe `@era/satellite-kit/auth/prisma-staff-sub-where`; **PR #243 r2** industry PK SQL + dry-run (`generate-migrate-sql.mjs`); **r3** finance SQL removed (audit chain); **r4** `migrate-sql-lib.mjs` Prisma table/column ids + CI `unified-auth-migrate-sql.spec.mjs`; erafinance PK prod **2026-12-29** (README); README CRM→retail→hotel→F&B + orch audit-chain warning; promotion gate + workforce `assertPlatformStaffReadyForSatelliteRole`; validation → HTTP **400** + `STAFF_CREDENTIAL_ERROR_*` / login codes; UI `parseApiError` **az/ru/en**; Nest audit `nestExpressAuditWebRequest`; Finance `auth.organizationIdLabel`; F&B PIN after terminal (ADR); **PR #233** cutover bundle + **idempotent redeploy**; PK SQL `scripts/unified-auth/`; **PR #243** negatives `staff-provision-user-keys.test` · `staff-session-lookup.test` · `industry-staff-login.test` · `users-service-session` · `auth-user-session`; legacy reprovision log `staff_provision_legacy_pk_pending_migration`; **PR #243 resume 2026-12-30:** merge #246/#250 + transition OR; whitespace-only password **400** (value not trimmed); migrate CI **22/22**. **PR #243 NO-GO `c3c16d08a`:** #250 update-path in `applyStaffProvisionOrchestratorCredentialSync`; `resolveStaffUserForWorkforceDeactivate` + test; `auth_user_id_map_export` + per-satellite orch workforce SQL; post-migrate Postgres proof (`unified-auth-post-migrate.integration.spec.ts`); merge #252 `check:nest-request-tenant`. **`bf2f12c47`:** `satellite-staff-refresh-handler` JWT `sub` fallback; orch workforce export/remap CLI; staff-provision jest mocks (deactivate helper) | [ADR](../adr/unified-auth-and-sessions.md) · [credential runbook](../runbooks/unified-auth-staff-credential-migration.md) | AC-* **🟡**; gate/sell/`*.yaml` unchanged |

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
