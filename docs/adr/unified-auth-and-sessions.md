# ADR: Unified auth and sessions (staff contour)

**Status:** Accepted  
**Date:** 2026-12-26  
**Supersedes (in part):** [cp-finance-handoff.md](./cp-finance-handoff.md) (Finance JWT handoff and dual browser tokens)  
**Related:** [control-plane-jwt-keys.md](./control-plane-jwt-keys.md) · [INTEGRATION_SSO_EVENTS.md](../INTEGRATION_SSO_EVENTS.md) · [cp-ai-support-center.md](./cp-ai-support-center.md) · [holdings-control-plane.md](./holdings-control-plane.md)

## Context

ERA 365 has one control plane (`era-orchestrator`) and eleven staff-facing applications that operators treat as one product: Orchestrator web, Finance ERP, and ten industry satellites (`INDUSTRY_SATELLITE_KEYS` in `era-orchestrator/apps/api/src/subscription/satellite-keys.constants.ts`).

Today:

- Passwords for platform staff live in multiple places (Orchestrator `User`, satellite-local `User` / `OpsUser`, Finance `User`, legacy `sso:no-password` rows).
- Staff identity keys differ: Orchestrator and Finance use PostgreSQL UUID (`uuid_generate_v4()`); hotel uses Prisma `uuid()`; nine other satellites use `cuid()` for local staff rows.
- Session transport differs: most satellites use httpOnly cookies via `AUTH_COOKIE_NAME` (kit default `era_session` when unset); Orchestrator web stores CP JWTs in `localStorage` (`era_orch_access_token` / `era_orch_refresh_token` per `era-orchestrator/apps/web/lib/orch-api.ts`); Finance web stores ERP JWT in `sessionStorage` / JS cookie `erafinance_access_token` and CP tokens in `erafinance_cp_*`, with `/auth/cp-handoff` one-time tickets ([cp-finance-handoff.md](./cp-finance-handoff.md)).
- Industry SSO uses HMAC tickets (`POST /auth/satellite-sso-ticket`, `POST /api/auth/sso/exchange`) — good for launcher deep links, but not a substitute for one password registry.
- Support chat (`SupportChatWidget` in `packages/satellite-kit`) uses a same-origin BFF (`/api/support` or Finance `/cp`) with **httpOnly** staff sessions; the BFF runs `readSatelliteStaffSession` + `verifyStaffAccessSession` (rejects agency/buyer/guest JWT actor claims), mints CP tokens S2S, and overwrites `satellite` on conversation create from `configureSupportBff` / Finance `finance_core`.

Owner-approved target: **one password registry**, **unified login UX**, **one session cookie standard per service**, **cross-system UUID** for every staff principal, **multi-org + holding** in a shared contract, **clean migration** (no long-lived compatibility shims), and **native Support** auth on the orchestrator user id.

## Decision

### 1. Single user and password registry (1A)

1. **Source of truth:** All **staff**, **accountant**, and **owner** credentials (email + password hash, lockout, password lifecycle flags) live **only** in Orchestrator `User` (`era-orchestrator/packages/database/prisma/schema.prisma`, `@id @db.Uuid`).
2. **Cross-system id:** Every orchestrator staff user has one **`sub` UUID** reused everywhere. Satellite and Finance local tables store **operational** fields only (role, permissions, PIN, branch, display name cache) keyed by that UUID — not a second password SoR.
3. **Eleven staff session services** (ten `INDUSTRY_SATELLITE_KEYS` + `finance_core`):

| # | Product | Repo folder | `satelliteKey` | Local staff table (ops profile) |
|---|---------|-------------|----------------|----------------------------------|
| 1 | Finance ERP | `era-finance-core` | `finance_core` | `User` (@db.Uuid) — operational mirror, not password SoR after cutover |
| 2 | Hotel PMS | `era-hotel-pms` | `industry_hotel_pms` | `User` (@default(uuid()) today; PK = Orch UUID after alignment) |
| 3 | Clinic | `era-clinic` | `industry_clinic` | `User` (cuid today → UUID) |
| 4 | F&B POS | `era-fnb-pos` | `industry_fnb_pos` | `User` (cuid → UUID) |
| 5 | Retail POS | `era-retail-pos` | `industry_retail` | `User` (cuid → UUID) |
| 6 | Logistics | `era-logistics` | `industry_logistics` | `User` (cuid → UUID) |
| 7 | Construction | `era-construction` | `industry_construction` | `User` (cuid → UUID) |
| 8 | CRM | `era-crm` | `industry_crm` | `User` (cuid → UUID) |
| 9 | Auto service | `era-auto-service` | `industry_auto_service` | `User` (cuid → UUID) |
| 10 | Wholesale | `era-wholesale` | `industry_wholesale` | `User` (cuid → UUID) |
| 11 | Bank (ops satellite) | `era-bank` | `industry_banking` | `OpsUser` (cuid → UUID; no `User` model) |

**Orchestrator web** (`era-orchestrator`, control plane) participates in the same cookie standard (`era_orchestrator_session`) but is not one of the eleven satellite/finance data-plane services.

**Not staff eleven (customer / device contours):** `era-bank-core` (headless engine), `era-bank-dbo` (customer channel), `era-data-hub`. **`apps/era-lab-connector`** and **`apps/clinic-nurse-app`** are **staff clients** of `era-clinic` `POST /api/auth/login` (they still receive a **token in JSON** while browsers use httpOnly `era_clinic_session`; legacy `era_session` cookie name remains accepted on Bearer/cookie reads). See §3.3.

4. **Provisioning:** Workforce hire / SSO / local login all resolve to the same Orchestrator `User.id`. Satellite `STAFF_PROVISIONED` and local rows link via `controlPlaneUserId` (new column name in PR 4; until then `cpEmploymentId` + email matching are bridge-only).
   - **`STAFF_PROVISIONED.payload.platformUserId`** is the Orchestrator `User.id` when the orchestrator already knows it (emitted on fan-out once CP credentials exist). The field is **optional on legacy rows** until reprovision/hire sync completes; satellites must persist `users.control_plane_user_id` whenever it is present, **even when the event carries only `pinHash`** (no deprecated plaintext `pin`). Without that link, `POST /api/auth/login` / terminal bind cannot resolve the local ops row after Orchestrator verify. Never copy a satellite-local `users.id` into `control_plane_user_id` as a substitute.
   - **PIN / tablet flows:** Orchestrator `verify-credentials` accepts **staff login** (`satellite_staff_login` / F&B `users.login`), never workforce **staffCode** (roster display id). F&B roster rows join CP via `users.cp_employment_id` = `payload.cpEmploymentId`; kit helpers `resolveLinkedStaffUserByCpEmployment` + `verifyRosterPinWithOrchestrator` enforce login-based verify.

#### 1.1 Request-scoped tenant after staff auth

- Satellites may hydrate a **process-wide** organization bind at boot (`onSatelliteBoot`). In **`deploymentTopology=SHARED`**, kit clears that bind after desired-state / runtime-config apply (`clearProcessOrganizationBind`) so one Nest process can serve multiple orgs.
- **`enterSatelliteTenant` / ALS `enterWith` do not survive** return from `authenticateUnifiedIndustryStaffLogin` or `authenticateIndustryStaffLogin` (`openStaffLogin` documents this). Nest has no Next `work-unit` fallback — Prisma tenant extension throws **`Satellite organizationId is not bound`** unless the handler entered the org.
- **Contract:** The tenant is set **once at the request boundary** (staff session org, refresh-token org, S2S body org, or explicit `runWithSatelliteTenant` after auth). **Never rely on the process bind inside a request.** Wrappers must **`async () => await …` inside ALS** — returning a lazy `PrismaPromise` from a sync callback runs the query after ALS exits and fails in SHARED.
- Successful unified/industry staff login returns `organizationId`. Every caller must run follow-up work (roles, outlets, cookies, audit, refresh reload) inside **`runWithSatelliteTenant` / `runInSatelliteTenant`** with that id.
- Kit: desired-state `onSharedOrgSnapshot` ALS; **`handleSatelliteStaffRefreshRequest`** binds tenant from refresh JWT `organizationId`; **`SatelliteMutationAuditInterceptor`** persists inside tenant ALS.
- Kit integration HTTP clients (**workforce policy**, **MDM person identity**, **platform catalog**, **fiscal routing**) resolve `organizationId` via `resolveIntegrationClientOrganizationId` / `requireIntegrationClientOrganizationId` (`packages/satellite-kit/src/integration/integration-client-organization.ts`) in order: **(1) explicit per-call argument**, **(2) request ALS**, **(3) process bind** (temporary DEDICATED/script fallback — see `docs/runbooks/kit-integration-client-tenant-fallbacks.md`). **MDM:** run `docs/runbooks/mdm-person-access-grant-backfill.md` on SHARED hotel/clinic **before** deploying kit PR #254 (`docker cp` bundle into the **current** container, dry-run → `--apply` → verify zero missing → remove file, then deploy). **Production calendar** via orchestrator catalog stays off unless `ERA_PRODUCTION_CALENDAR_VIA_ORCH=1` ([production-calendar-ecosystem.md](./production-calendar-ecosystem.md)). Prisma `resolveSatelliteTenantFilter` still uses process bind outside requests — unchanged until final tenancy PR.
- **SHARED contract test (kit):** `shared-integration-client-tenant.contract.test.ts` — mirrors the F&B `fnb-shared-auth-tenant-flow` harness for integration clients; satellites add their own Nest/DB proofs on top.
- **Finance (`finance_core`, Nest — not kit ALS):** Request tenant is `tenantContextStorage` in `era-finance-core/apps/api/src/prisma/tenant-context.ts` (`runWithTenantContext` / `runWithTenantContextAsync`). Global `TenantContextInterceptor` binds JWT `organizationId`, audit-engagement override, or buyer session; `null` org fails closed on tenant models. Exceptions: super-admin `skipTenantFilter` only on `/api/admin/*`, and `audit-archive.worker.ts` cross-org archive. Boot/runtime-config (`onSatelliteBoot`) does **not** replace per-request tenant — including production SHARED (`era_finance`) where process bind may still list a default org. Workers/crons/S2S/public handlers enter org via `runWithTenantContextAsync`; org list comes from Finance `Organization`, not orchestrator pool (Finance-specific). CI: `.github/workflows/finance-tenant-contract.yml` runs `apps/api/src/prisma/tenant-context.contract.spec.ts` (Postgres isolation + interceptor). Finance is **not** enrolled in `scripts/check-nest-request-tenant.mjs`.
- **Reference implementation:** `era-fnb-pos` Nest (`bridge.ts` `runWithStaffTenantIfPresent`, auth controllers, `fnb-terminal-bind.flow.ts`, jobs) + `npm run check:nest-request-tenant` (alias `check:fnb-nest-request-tenant`). Port the same pattern to clinic, hotel, retail, construction, and the rest. **Bank ops (`era-bank`, PR12 wave3):** `withBankStaffHttp` + `era-bank.json` enforce; logistics/CRM bridge shape (no session-swallow; optional bind skips module gate only).
- **CI guard enrollment:** `scripts/check-nest-request-tenant.mjs` scans every `nest/**` file with `@Controller`, `register(http)` / `register*Routes` modules (CRM `integrations-routes` sync callbacks, kit `mount()`, bank `http.all` proxy loops, pathless `@Get()` roots), inventories **declared vs scanned** routes (unparsed callbacks fail the gate), and checks **each route handler** for a strict tenant wrapper (`runInSatelliteTenant`, `withHotelTenant`, satellite `runWith*Tenant`, `enterSatelliteTenant`, `enterRequestTenant`, …) — not `requestOrganizationId` / kit `send()` unless listed in enroll config (`trustedHandlers`, `trustedKitSendHandlers`, `desktopMutateHelper`) or a **post-login gap** after `authenticateUnifiedIndustryStaffLogin`, plus `nest/bridge.ts` session-swallow and `src/**/*.worker.ts` background jobs (with optional `backgroundJobExclude` / extra `backgroundJobs` paths in config). **Report-only by default**. To **enforce**, add `scripts/nest-request-tenant/<era-dir>.json` with `"enforce": true`, optional `allowlist` (repo-root file paths or `path#handlerId` lines), optional `strictTenantWrappers`, and optional job paths. Next App Router bridge routes stay on `npm run check:bridge-tenant-bind` (always enforced, includes clinic `sanatorium/episodes/from-stay`). Gates run early in `npm run run:quality-gates` and CI `packages`.
- **Rollout order:** deploy **orchestrator** (hire/reprovision writes `platformUserId`, credential sync) → deploy **fnb-pos** (explicit tenant + PIN `sub` = roster id) → **reprovision** staff still missing `control_plane_user_id` before SHARED login/PIN UAT.

### 2. Unified login forms (2B)

#### 2.1 Orchestrator `/login`

- Canonical platform entry: `https://app.era-365.online/login` (`era-orchestrator/apps/web/app/login/page.tsx`).
- Performs Orchestrator `POST /auth/login` (`era-orchestrator/apps/api/src/auth/auth.controller.ts`): **email + complex password** for portal-eligible roles only; login/phone aliases and PIN-like passwords are rejected. Satellites authenticate via S2S `verify-credentials`.
- After login, launcher SSO to satellites continues to use `POST /auth/satellite-sso-ticket` + `/sso/callback` → `POST /api/auth/sso/exchange` (unchanged contract, but session JWT `sub` must be Orchestrator UUID).

#### 2.2 Local `/login` on every satellite and Finance

- Each of the eleven apps exposes **`/login`** with one **shared** form component in `@era/satellite-kit/ui` (**login / phone / email**, password or PIN, org selector when needed, i18n az/ru/en). **Email is required only for administrators** (org owners / explicit ADMIN provisioning); frontline staff without mailboxes sign in with login or phone plus existing PIN/password.
- **Server path:** satellite/finance API verifies credentials **server-to-server** against Orchestrator (`POST /auth/login` or dedicated `POST /internal/v1/auth/verify-credentials` in PR 2), then mints a **local** httpOnly session JWT (existing `AUTH_JWT_SECRET` / org-scoped claims) and sets the service cookie (§3.1).
- **Tablets/terminals** that cannot round-trip through Orchestrator UI use this local form (F&B PIN flow remains separate after password logout per existing kit rules).
- **No** redirect of authed satellite staff to Orchestrator for day-to-day ops login except optional “Forgot password” deep link to Orchestrator settings (PR 2).

### 3. Unified session, multi-org, and holdings (3A)

#### 3.1 httpOnly cookie standard (eleven data-plane services + orchestrator web)

**Rule:** Each app uses exactly one httpOnly staff session cookie named `era_<service>_session`. The bare name `era_session` is **forbidden** in production (kit default may remain only until PR 4 migration). Finance retires `erafinance_access_token` in `sessionStorage`, JS cookie, and CP handoff ticket ingress.

| Service | Target cookie | Current default / notes |
|---------|---------------|-------------------------|
| Orchestrator web (CP) | `era_orchestrator_session` | `localStorage` `era_orch_*` → migrate to httpOnly BFF (PR 2) |
| Finance web | `era_finance_session` | `erafinance_access_token` + `erafinance_cp_*` + `/auth/cp-handoff` |
| Hotel PMS | `era_hotel_session` | Compose `HOTEL_AUTH_COOKIE_NAME`; code fallback `era_session` in `.env.example` |
| Clinic | `era_clinic_session` | `era-clinic/.env.example` |
| F&B POS | `era_fnb_session` | Compose; OpenAPI `fnb-pos-api-v1.yaml`; some tests say `era_fb_session` (alias removed at cutover) |
| Retail POS | `era_retail_session` | `AUTH_COOKIE_NAME` unset → `era_session` |
| Logistics | `era_logistics_session` | unset → `era_session` |
| Construction | `era_construction_session` | unset → `era_session` |
| CRM | `era_crm_session` | unset → `era_session` |
| Auto service | `era_auto_service_session` | unset → `era_session` |
| Wholesale | `era_wholesale_session` | unset → `era_session` |
| Bank ops | `era_bank_session` | unset → `era_session`; staff model `OpsUser` |

Cookie attributes (PR 2 contract): `HttpOnly`, `Secure` in production, `SameSite=Lax`, `Path=/`, domain per deployment host map in [ECOSYSTEM_URLS.md](../ECOSYSTEM_URLS.md).

#### 3.3 Standalone staff clients vs browsers

- **Browsers** (shared `StaffLoginForm` → Next BFF): login/refresh responses **strip** `token` / `accessToken` / `refreshToken` from JSON; only httpOnly `era_<service>_session` (+ `_refresh`) are set.
- **Standalone** (nurse tablet, lab connector, other non-browser callers): same `POST /api/auth/login` body (`login`, `password`, optional `orgNo`) receives **`token` in JSON** (and may send `Authorization: Bearer` or `Cookie: era_session=<token>` on follow-up calls). Detection uses `wantsStaffLoginTokenInBody` in `packages/satellite-kit` (legacy `login` field, lab connector UA, `X-Era-Standalone-Auth: 1`, etc.).
- Session verification for all clients: `readSatelliteStaffSession` accepts the service cookie **or** Bearer **or** legacy `era_session` cookie value.

**Finance CP billing proxies:** After cutover, Finance web calls Orchestrator `/cp/*` using a **server-side** CP token exchange bound to the same staff session — not a second client-held CP access token in `sessionStorage`.

#### 3.2 Shared auth session contract (`@era/contracts` + satellite-kit)

Staff session JWT (all eleven) embeds at minimum:

- `sub` — Orchestrator `User.id` (UUID string)
- `email`
- `organizationId` — active org UUID
- `role` / `roles[]` / `isOwner` — satellite operational mapping
- `financeRole` — when entitled (OWNER, ADMIN, ACCOUNTANT, …)
- `permissions[]` — satellite catalog keys (Variant A, unchanged)
- `sessionVersion` — orchestrator-driven invalidation (password reset / force change)

**Multi-org:**

- List memberships: Orchestrator `GET /memberships` (Bearer) — proxied from Finance when `ERA_CONTROL_PLANE_RBAC_PROXY=true`.
- Switch org: `POST /auth/switch-organization` with `{ organizationId }` → new access token claims; each app re-issues its httpOnly cookie.
- **Visibility:** UI lists **only** organizations the user belongs to. If exactly one org, hide the switcher. Holding consolidation does not imply access to child org ERP without membership.

**Holdings:** Live permission for consolidated reporting uses Orchestrator `GET /internal/v1/holdings?userId=` / `GET /internal/v1/holdings/:id?userId=` ([holdings-control-plane.md](./holdings-control-plane.md)). Finance remains consumer only.

### 4. Clean migration and tests (4A)

#### 4.1 UUID migration (nine satellites + bank ops)

**Orchestrator `User.id` is canonical JWT `sub`.** Hotel (and other industry DBs) may still differ from orchestrator ids until `scripts/unified-auth/migrate-industry_*-user-ids.sql` run (Hotel: `control_plane_user_id` map). **Finance (`erafinance`):** user PK alignment is **not** covered by industry scripts — separate owner procedure required (`audit_logs` HMAC chain, JSON approver ids); see `scripts/unified-auth/README.md`.

**Migrate local primary key to Orchestrator UUID:**

| Repo | Staff model | Current `@id` | Tables referencing staff id (non-exhaustive; migrate all FKs) |
|------|-------------|---------------|----------------------------------------------------------------|
| `era-clinic` | `User` | cuid → **orch UUID (prod PK migrated 2026-12-29)** | `UserLogin`, `Practitioner.userId`, `SatelliteAuditLog.userId`, … |
| `era-fnb-pos` | `User` | cuid | `SatelliteAuditLog`, workforce `StaffRoster` links, … |
| `era-retail-pos` | `User` | cuid | `UserLogin`, `SatelliteAuditLog`, … |
| `era-crm` | `User` | cuid | `Lead.ownerId`, `UserTelephonyExtension`, `UserGroupMember`, `SatelliteAuditLog`, … |
| `era-wholesale` | `User` | cuid | `SatelliteAuditLog`, … |
| `era-logistics` | `User` | cuid | `SatelliteAuditLog`, … |
| `era-construction` | `User` | cuid | `SatelliteAuditLog`, … |
| `era-auto-service` | `User` | cuid | `SatelliteAuditLog`, … |
| `era-bank` | `OpsUser` | cuid | `OpsSession.opsUserId`, `OpsActionLog.opsUserId`, `SatelliteAuditLog.userId` |

**DB migration plan (per satellite database):**

1. **Backup:** pg_dump snapshot per DB; verify restore on staging.
2. **Mapping table:** `_auth_user_id_map (old_id text PK, new_id uuid NOT NULL, orch_user_id uuid NOT NULL, migrated_at timestamptz)`. Industry DBs: populate from `control_plane_user_id` where PK still local or mismatched UUID. **Finance:** out of scope for generated industry SQL — chain-aware procedure pending. **Execution order (prod, industry):** CRM → retail → hotel → F&B — see `scripts/unified-auth/README.md` (`pg_dump -Fc`, `*-dryrun.sql`, verification). Orchestrator control-plane DB: no bulk `users.id` / `audit_logs.user_id` rewrite without audit reseal (chained hashes include `user_id`).
3. **Dry-run:** SQL transaction rolled back; counts of orphan FKs, duplicate emails, mismatched org. **Staff credential backfill:** `migrate-staff-credentials-from-satellites.ts` uses **Prisma-derived `User` + `Role` maps** (includes `sso:no-password` staff for login/phone aliases only). Password hash copies **only** into Orchestrator `users.password_hash` (single SoR); `staff_credential_class` from `staffCredentialClassForRoleCode` on first transfer. Hash mismatches abort unless an explicit `STAFF_MIGRATE_CONFLICT_RESOLUTION` `keep-orch-password:satellite:…:…:…` triple documents keeper choice (rehearsal: F&amp;B FB_MANAGER only). **Deploy:** bundled `scripts/dist/migrate-staff-credentials-all.cjs` in the orchestrator image; `migrate-all.sh` invokes it with compose env (no host `POSTGRES_PASSWORD`). One-time import labels gate password/class/alias writes on re-run. **One-time import marker** `user_staff_satellite_imports` (label only, no alternate hashes); re-runs never resurrect revoked passwords or overwrite satellite profile DBs. **Logout:** `handleSatelliteStaffLogoutRequest` revokes **current** access/refresh JWT `jti` (`staff-session-revocation`) and clears cookies — does **not** bump global `sessionVersion` (other devices stay signed in until password reset). **Lab/nurse:** standalone JSON `token`; browsers never receive bare `era_session` except legacy lab connector detection. **Admin/provision create:** S2S `upsert-satellite-staff` then local ops profile (`passwordHash = sso:no-password`); rollback `rollback-satellite-staff` on local failure. New memberships: explicit owner codes only, else **USER**.
4. **Ongoing password/PIN changes:** only Orchestrator (`set-staff-password`, workforce employment sync, or orchestrator admin UI). Satellites verify via `verify-credentials`; local `passwordHash` is not a second SoR (`changeUnifiedStaffLocalPassword` verifies and sets at CP only). **Password tier:** `users.staff_credential_class` (`STAFF` | `MANAGER`) is set from satellite S2S `staffCredentialClass` (derived from local admin/manager role codes via `staffCredentialClassForRoleCode`). `MANAGER` tier requires complex passwords at upsert/set even when CP membership stays `USER` — this does **not** grant orchestrator portal access. Frontline roles keep 4-digit PINs. **Promotion STAFF → MANAGER:** orchestrator S2S (`upsert-satellite-staff`, `set-staff-password`) rejects tier promotion without a new complex `plainPassword` in the **same** request (prevents a manager login from keeping a frontline PIN). Existing rows already at `MANAGER` tier are unaffected; ordinary staff PIN updates and manager password rotations without role change stay as today. Satellite role-edit forms (hotel/crm/clinic SatAdmin) require the new password when promoting.
5. **Ongoing provisioning (2026-12-29):** Every `STAFF_PROVISIONED` **create** sets satellite `User.id` and `controlPlaneUserId` to orchestrator `User.id` (`applyStaffProvisionLocalUser` in `@era/satellite-kit`). JWT `sub` is always the orchestrator UUID. **Transition (pre-PK migration):** session/login lookups match `User.id = sub` **or** (when `sub` is a Postgres UUID string) `controlPlaneUserId = sub` (`prismaStaffUserSubOrControlPlane` — **must not** pass legacy CUID `sub` into `@db.Uuid` columns); legacy rows stay **ACTIVE** on reprovision — update `controlPlaneUserId` only, log pending PK in migration reports. **Per satellite**, after prod SQL migration is applied and verified (`scripts/unified-auth/README.md` checklist), remove the `controlPlaneUserId` OR fallback in application code in a **separate** follow-up PR. **Clinic production** PK migration completed 2026-12-29 (may drop OR there first); other satellites: `scripts/unified-auth/`.
6. **Finance login:** same industry form as satellites — six-digit **org code** (device-local persistence), login/phone/email, password/PIN; `orgNo` resolves to org UUID before `verify-credentials` (disambiguates duplicate logins across orgs). Device-local **recent login** datalist (`erafinance_login_recent_emails`) is preserved on the Finance `/login` page.
7. **Cookies:** browsers get `era_<service>_session` only. **F&B shared terminals:** manager activates the device (`POST /api/auth/terminal`). **After** activation (`era_fnb_terminal` / terminal cookie valid for the outlet), ordinary `POST /api/auth/login` accepts waiter **numeric PIN** for non-manager roles (same body as the industry login form); **before** activation it returns `TERMINAL_REQUIRED` and does not accept PIN-like passwords. `POST /api/auth/pin` remains an optional dedicated terminal waiter path. Manager roles and permission bypass users may use complex passwords on `POST /api/auth/login` without a terminal cookie. **Deferred TD:** manager-bound device gate for nurse/lab tablets and other satellites (documented; F&B only in this wave).
8. **Maintenance window:** force logout all staff sessions (acceptable one-time).
9. **BFF logout (industry satellites):** Next `POST /api/auth/logout` must forward **access and refresh** cookies (and legacy contour where applicable) to Nest so `finishSatelliteStaffLogout` revokes refresh `jti` even when access JWT is expired — use `forwardSatelliteStaffLogoutToNest` in `@era/satellite-kit`. **Finance core** uses a separate Nest JWT stack (see finance auth ADR); replay-after-logout there may need an explicit refresh-revocation design if not yet wired.
10. **Apply:** `UPDATE` all FK columns using map; `ALTER` `User.id` / `OpsUser.id` to UUID type; add `controlPlaneUserId` if not sole PK.
11. **Integrity:** `NOT EXISTS` orphan FK checks; spot-check `cpEmploymentId` rows; run satellite jest auth specs.
12. **Decommission:** drop `_auth_user_id_map` after sign-off.

No dual-read of cuid + uuid in session JWTs after cutover.

#### 4.2 Tests (required before SHIPPED)

New e2e suite (PR 2–5, `e2e/unified-auth/`):

| Scenario | Assert |
|----------|--------|
| Direct local login | Each satellite `/login` + Finance `/login` → httpOnly target cookie; API `GET /api/auth/me` returns Orch UUID `sub` |
| Tablet login | F&B terminal password path uses local form + cookie (no Orchestrator UI hop) |
| SSO from Orchestrator | Launcher ticket → `/sso/callback` → same `sub` as password login |
| Finance multi-org | Two memberships → switcher visible; switch org updates `organizationId`; holding report only when `canViewReports` |
| Visibility isolation | User A cannot list or switch to org B without membership |
| Logout | Clears service cookie; refresh fails |
| Support | Widget `POST /v1/support/conversations` with session-derived auth (§5) |

### 5. Native support chat (5A)

1. **Auth:** `POST /v1/support/*` (non-webhook) authenticates staff via the **unified Orchestrator UUID** in the staff session (BFF forwards `Authorization: Bearer` minted from httpOnly cookie or server session). `userId` + `organizationId` on `support_conversations` reference Orchestrator ids.
2. **Remove** any satellite-side proxy tokens, `SUPPORT_TOKEN_SECRET`, or `actorExternalId` workaround introduced for pre-unified auth (none in master today; widgets use `accessToken` prop).
3. **Gemini config:**
   - **Default:** one platform `SUPPORT_GEMINI_API_KEY` in `era_managed_secrets` + `SystemConfig` `support.gemini.chat_model` / `support.gemini.synthesis_model` ([cp-ai-support-center.md](./cp-ai-support-center.md)).
   - **Optional overrides:** `support.gemini.<satelliteKey>.api_key_secret` and/or `support.gemini.<satelliteKey>.chat_model` for per-vertical tuning (PR 5).

### 6. Separate external user contours (isolated)

These **must not** share staff cookies, staff UUIDs, or Support staff auth:

| Contour | Entry | Session | SoR |
|---------|-------|---------|-----|
| Hotel agency portal | Orch `/agency/login` → hotel `/agency/*` | `era_agency_session` | `AgencyPortalAccount` |
| Finance trade-credit buyer | Orch `/buyer/login` → Finance `/buyer` | `era_buyer_session` | `BuyerPortalAccount` |
| Hotel guests / clients mobile | Guest app / portal tokens | device or portal token (not staff JWT) | hotel guest care APIs |

Agency and buyer passwords may remain in Orchestrator portal account tables until a later ADR; they are **not** part of the eleven staff services.

### 7. Rollout plan (PR chain)

| PR | Scope | Outcome |
|----|--------|---------|
| **PR 1** (this document) | ADR + documentation chain | Accepted architecture; no runtime code |
| **PR 2** | Orchestrator + `packages/satellite-kit` + `@era/contracts` | Shared login component, S2S verify, multi-org switch contract, `era_orchestrator_session`, BFF support bearer |
| **PR 3** | `era-finance-core` | `era_finance_session` httpOnly; remove `cp-handoff` / `sessionStorage` tokens; multi-org/holding e2e |
| **PR 4** | Ten industry satellites + `era-bank` | UUID migration, `era_<service>_session` enforcement, shared `/login`, jest + e2e |
| **PR 5** | Support + Gemini | Native support on eleven staff shells; kit `support/bff-bindings`, live staff session gate, Express `/api/support/*path`; per-satellite Gemini overrides on Orchestrator |

## Consequences

- One password rotation and lockout policy for staff (Orchestrator).
- JWT signing keys ADR ([control-plane-jwt-keys.md](./control-plane-jwt-keys.md)) still governs CP access tokens; Finance-local ERP JWT remains `ERA_JWT_SECRET` but `sub` is always the Orchestrator user UUID.
- Rolling deploy requires coordinated logout; no infinite dual-token period.
- Bank ops migration renames `OpsUser.id` but keeps branch-bound RBAC model.

## References (code anchors)

- Orchestrator login: `era-orchestrator/apps/api/src/auth/auth.service.ts` (`login`, `switchOrganization`)
- Satellite SSO exchange: `packages/satellite-kit/src/auth/sso-exchange.ts` (`executeSatelliteSsoExchange`)
- Finance session keys: `era-finance-core/apps/web/lib/session-keys.ts`
- Finance handoff: `era-finance-core/apps/web` `/auth/cp-handoff`, `era-orchestrator/apps/web/lib/open-finance.ts`
- Cookie helper: `packages/satellite-kit/src/auth/session.ts` (`authCookieName`)
- Support widget: `packages/satellite-kit/src/ui/SupportChatWidget.tsx`

## Appendix A — Orchestrator internal service authentication (2026-12-30)

**Status:** Accepted (implementation on `cursor/orchestrator-unified-service-auth-*`)

### Problem

`JwtAuthGuard` is global. Service callers send machine bearer tokens, not staff JWTs. `@Public()` alone skipped user-JWT parsing without enforcing service tokens on some routes (referrals, quota).

### Decision

- `@ServiceAuth(<policy>)` on service-only controllers or handlers, enforced by global `ServiceAuthGuard` together with `JwtAuthGuard`.
- Policies: `satelliteEventOnly`; `financeControlPlane` (Finance `CONTROL_PLANE_SERVICE_TOKEN` + `ORCHESTRATOR_INTERNAL_SERVICE_TOKEN` alias — includes `POST /internal/v1/network-documents/deliver`, same credential as quota/referrals); `financeControlPlaneHeader` (reference-data validate-key: Bearer or `x-control-plane-service-token`); `controlPlaneOrSatellite`; `orchestratorInternalOrControlPlane` (holdings); `licensingSeatCheck` (`ORCHESTRATOR_INTERNAL_SERVICE_TOKEN` with managed-secret rotation, else `SATELLITE_EVENT_SERVICE_TOKEN`); `siteConfigInternalRead` (satellite token in production; satellite or internal in non-prod).
- Fail closed in every environment when required server tokens are unset (local dev must set service tokens — cloud profile `build` / `.env.example` names).
- Service-only routes reject verified user JWTs with **403**. `@ServiceAuthExempt()` on a handler opts out of class-level `@ServiceAuth` only (MDM `GET /internal/v1/mdm/health`).
- Documented mixed routes use `@ServiceAuthException(reason)` (buyer-portal invite/revoke, attendance device tokens, Traefik maintenance forward-auth). Agency-portal hotel invite uses `@ServiceAuth("satelliteEventOnly")` on the route.
- Finance non-production uses `CONTROL_PLANE_SERVICE_TOKEN` (and documented aliases), not satellite event tokens, for quota/referrals/network-documents.
- Owner (2026-12-30): enable orchestrator quota assert and capacity reporting with this auth; orchestrator is the single writer of billable usage for Finance operations — Finance duplicate `BillingMeterService` recording on invoice/WhatsApp/OCR assert paths was removed.
- Preflight (repo root, read-only Postgres): `source scripts/cloud/era-env.sh build && npx tsx era-orchestrator/scripts/quota-assert-preflight.ts`
- **Finance usage readers (2026-12-30):** Removing duplicate Finance `BillingMeterService.recordUsage` on invoice/OCR/WhatsApp quota assert does not affect trade-credit metering — Finance `trade-credit-meter.service.ts` and `billing-settlement.service.ts` still read Finance-local `accumulatedBalance` / `UsageMeterEvent` for buyer/enrich paths. Orchestrator remains SoR for CP quota meters touched by satellite/Finance assert APIs.