## API (auth / subscription)

| Endpoint | Handler |
|----------|---------|
| `GET /memberships` | `membership.controller.ts` |
| `POST /auth/register-organization` | `auth.controller.ts` — provisions org-only trial |
| `POST /auth/switch-organization` | `membership.controller.ts` |
| `GET /v1/invites/pending` | `organization.controller.ts` — pending invites for current user email (company-less onboarding) |
| `POST /v1/invites/:id/accept` | `organization.controller.ts` — accept invite → create membership. `OWNER` and roles cloned from `OWNER` return `403 CANNOT_ASSIGN_OWNER` |
| `GET /team/members` | `organization.controller.ts` — active members (`deletedAt` null) |
| `GET /team/members/deactivated` | same — soft-deactivated members (who, when, actor, reason, `MANUAL` vs `WORKFORCE_TERMINATION`) |
| `POST /team/members/:userId/deactivate` | same — soft deactivation; not self; not owner; does not terminate employment. Revokes this org's sessions and satellite bindings |
| `POST /team/members/:userId/restore` | same — restores membership with an explicit role; does not un-terminate employment. `OWNER` and roles cloned from `OWNER` return `403 CANNOT_ASSIGN_OWNER` |
| `GET /team/members/:userId/history` | same — append-only `organization_membership_events` |
| `POST /team/invites` | same — invite. `OWNER` and roles cloned from `OWNER` return `403 CANNOT_ASSIGN_OWNER` |
| `POST /team/access-requests/:id/approve` | same — approve. `OWNER` and roles cloned from `OWNER` return `403 CANNOT_ASSIGN_OWNER` |
| `GET/PATCH /platform/v1/organizations/me/profile` | `organization-profile.controller.ts` — OrgOwner branding SoR (multi-contact/address); CP-ORG-PROFILE-01 |
| `GET/PATCH /platform/v1/organizations/me/guest-app` | `guest-app.controller.ts` — OrgOwner guest-phone brand; CP-GUEST-APP-01. Not letterhead |
| `GET /platform/v1/guest-app/:organizationId/brand` | `guest-app.controller.ts` — public brand for `apps/guest-app` (empty when disabled) |
| `GET /internal/v1/organizations/:id/guest-app-snapshot` | `internal-organizations.controller.ts` — same brand, service token |
| `GET/PATCH /platform/v1/organizations/:id/profile` | same; membership or super-admin |
| `GET /internal/v1/organizations/:id/profile-snapshot` | `internal-organizations.controller.ts` — S2S branding snapshot (service token) |
| `PATCH /internal/v1/organizations/:id/profile-bank-line` | `internal-organizations.controller.ts` — Finance primary bank → denormalized `bankLine` (service token; CP-ORG-PROFILE-01) |
| `GET /internal/v1/organizations/:id/access/:code` | `internal-organizations.controller.ts` — Finance reads org connector id + secret (service token). Inactive codes are not found |
| `GET /v1/subscription/me` | `subscription.controller.ts` — satelliteEntitlements, connectableSatellites |
| `GET /v1/satellites/launch-url` | `satellite-launch-url.controller.ts` — owner launcher baseUrl from SatelliteEndpoint; env fallback only when endpoint not disabled; `403 SATELLITE_SUSPENDED` when entitlement.suspendedAt set |
| `GET /v1/connector/resolve` | `connector-resolve.controller.ts` — public (no bearer) clinic `baseUrl` for Lab Connector by 6-digit `orgCode`; satellite key `industry_clinic`; hard throttle; suspended → 403; no secrets |
| `GET /v1/structure/tree` | `structure.controller.ts` — Org→Dept→Sat→Outlet tree (effective suspend/block) |
| `POST /v1/structure/departments` | `structure.controller.ts` — owner creates DEPARTMENT under STANDALONE root |
| `POST /v1/structure/satellites/:key/suspend` | `structure.controller.ts` — owner kill sat (`suspendedAt` + endpoint disable) |
| `GET/POST /v1/structure/outlets` | `structure.controller.ts` — commercial outlet list/create |
| `PATCH/DELETE /v1/structure/outlets/:id` | `structure.controller.ts` — outlet update/retire |
| `POST /internal/v1/structure/outlets/upsert` | `structure-internal.controller.ts` — F&B/retail register commercial outlet (`@ServiceAuth("controlPlaneOrSatellite")`) |
| `POST /internal/v1/licensing/seats/check` | `licensing-seats.controller.ts` — hotel PMS seat check (`@ServiceAuth("licensingSeatCheck")`; `ORCHESTRATOR_INTERNAL_SERVICE_TOKEN` or satellite event token) |
| `GET /v1/internal/site-config/:key` | `internal-site-config.controller.ts` — S2S site config read (`@ServiceAuth("siteConfigInternalRead")`; fail closed) |
| `POST /platform/reference-data/validate-key` | `reference-data.controller.ts` — Finance entitlement key validate (`@ServiceAuth("financeControlPlaneHeader")`; `x-control-plane-service-token` or Bearer) |
| `GET/PATCH /v1/admin/organizations/:id/channels` | `admin-channels.controller.ts` — SA integration channels |
| `POST /v1/admin/organizations/:id/channels/resync` | `admin-channels.controller.ts` — SA recompute PLATFORM edges (+ children) |
| `POST /v1/admin/channels/resync-all` | `AdminChannelsBatchController` — lab/staging backfill all orgs |
| `GET/PATCH /platform/v1/channels` | `platform-channels.controller.ts` — org JWT list + acceptor disable |
| `GET/PATCH /v1/internal/channels` (+ `/check`) | `internal-channels.controller.ts` — satellite BFF + live gate (service token) |
| `GET /v1/comms/recipients` | `comms.controller.ts` — active-org members as Comms recipients |
| `GET/POST /v1/comms/threads` | `comms.controller.ts` — list / create thread (recipients required) |
| `GET /v1/comms/threads/:id` | `comms.controller.ts` — thread detail (participant only) |
| `POST /v1/comms/threads/:id/reply` | `comms.controller.ts` — reply + notify |
| `POST /v1/comms/threads/:id/read` | `comms.controller.ts` — mark read |
| `GET/POST /v1/support/conversations` | `support.controller.ts` — JWT `sub` + `organizationId` on `support_conversations`; industry shells reach via `/api/support` BFF (`readSatelliteStaffSession`, server `satelliteKey` on create); Finance via `/cp` (`finance_core` overwrite); no browser bearer |
| `POST /v1/support/conversations/:id/messages` | `support.controller.ts` — user message, Gemini or deterministic fallback, dedup into `support_items` |
| `GET/PATCH /v1/support/admin/conversations` | `support-admin.controller.ts` — super-admin inbox, status, category, channel reply |
| `GET/PATCH /v1/support/admin/items` | `support-admin.controller.ts` — bug and feature tracker |
| `GET /v1/support/admin/reports` | `support-admin.controller.ts` — hourly reports |
| `POST /v1/support/admin/reports/generate` | `support-admin.controller.ts` — run the hourly synthesis now |
| `POST /v1/support/webhooks/whatsapp` | `support-webhooks.controller.ts` — signature or unconfigured drop |
| `POST /v1/support/webhooks/telegram` | `support-webhooks.controller.ts` — secret token or unconfigured drop |
| `/v1/documents/*` | `documents.controller.ts` — cases, files, register, start, archive, tasks/mine, tasks/overdue, tasks/assign, decide (`returnToStep`), locations, templates, `PATCH templates/:id` (blocked while an OPEN route uses it), `PATCH templates/:id/layout`, `PATCH cases/:id/files/:fileId` (CP-DOC-01). Reads require org membership. Edges are a 1→n chain |
| `POST /auth/home-organization` | `auth` / membership — set `isHome` for Control Home default org |
| `POST /v1/subscription/connect-satellite` | `subscription.controller.ts` — owner Connect |
| `POST /v1/billing/toggle-module` | `billing.controller.ts` — owner module enable/disable + 7d SKU grace / late-month `confirmLateMonth`; best-effort `syncForOrg`; response `synced` |
| `POST /v1/billing/toggle-bundle` | `billing.controller.ts` — same Sync notify as toggle-module |
| `GET /v1/billing/module-states` | `billing.controller.ts` — pending deactivation flags |
| `GET /v1/admin/mdm/companies` | `admin-mdm.controller.ts` — legal entities (name decrypt + org fallback) |
| `GET/PATCH /v1/admin/reference/policy` | `admin-reference.controller.ts` — proxies hub reference policy |
| `GET /v1/admin/reference/orgs` | per-org `referenceSource` |
| `PATCH /v1/admin/reference/orgs/:orgId` | set `hub` or `excel`, then runtime-config sync |
| `GET /v1/admin/organizations` | `admin-organizations.controller.ts` — list/search |
| `GET /v1/admin/organizations/:id/subscription-tree` | `admin-billing.controller.ts` |
| `PATCH /v1/admin/organizations/:id/subscription/trial` | `admin-billing.controller.ts` — date / perpetual / ± months |
| `PATCH /v1/admin/organizations/:id/billing-coverage` | `admin-billing.controller.ts` — "covered until" (`billingCoveredUntil` + `expiresAt`, status ACTIVE; null clears). ADR billing-enforcement-satellites |
| `POST /internal/v1/entitlements/validate` | `entitlements.controller.ts` — SOFT/HARD matrix for Finance + kit satellite gate (service tokens as snapshot) |
| `PATCH /v1/admin/organizations/:id/deployment-topology` | `admin-billing.controller.ts` — SHARED/DEDICATED/ONPREM; optional applyLicenseDefault |
| `PATCH /v1/admin/config/trial-allowlist` | `admin-billing.controller.ts` |
| `POST /v1/admin/organizations/:id/connect-preset/sanatorium` | `admin-billing.controller.ts` |
| `GET/PUT /v1/admin/orgs/:orgId/elektraweb-bridge` | `elektraweb-bridge-policy.controller.ts` — hotel Elektraweb dual-run policy (PSA) |
| `GET/PUT /v1/admin/orgs/:orgId/clinic-cutover` | `elektraweb-bridge-policy.controller.ts` — clinic dual-run + hotel org link |
| `POST /v1/admin/orgs/:orgId/sync-satellite-bindings` | `satellite-org-bind-sync.controller.ts` — bind + runtime-config (incl. vendor policies) |
| `POST /v1/admin/orgs/:orgId/placement-batches` | `placement-job.controller.ts` — Start → PROVISION + recipe/composeYaml + process log; inline lab + autopilot→DONE (env); targetHost required; SHARED↔ONPREM → REJECTED |
| `GET /v1/admin/orgs/:orgId/placement-batches` | `placement-job.controller.ts` — batch + jobs + processLogs |
| `POST /v1/admin/orgs/:orgId/placement-jobs` | `placement-job.controller.ts` — legacy single PlacementJob create |
| `GET /v1/admin/orgs/:orgId/placement-jobs` | `placement-job.controller.ts` |
| `POST /v1/admin/placement-jobs/:id/advance` | `placement-job.controller.ts` — configure/freeze/export/import/cutover/smoke/complete/rollback (service) |
| `GET /v1/placement-agent/jobs` | `placement-agent.controller.ts` — host poll PROVISION + recipe (Bearer host token) |
| `POST /v1/placement-agent/jobs/:id/apply-log` | Host agent apply log (+ process log line) |
| `POST /v1/placement-agent/jobs/:id/report-provision` | ok → CONFIGURE (Sync) + autopilot FREEZE→DONE unless ERA_PLACEMENT_AUTOPILOT=0; fail → FAILED |
| `GET /v1/internal/satellite-pool/members` | Pool org list by `satelliteKey`+`baseUrl` (service token; cron SoR) |
