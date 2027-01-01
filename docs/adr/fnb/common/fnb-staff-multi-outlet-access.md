# ADR: F&B staff on multiple outlets (spec 25.6)

**Status:** Accepted (2026-12-30)  
**Context:** `StaffRoster.outletId` allowed only one ops outlet per PIN/card/desktop session. Multi-property staff (e.g. two cafés in one org) need the same login and PIN on several outlets without duplicating roster rows. Terminal binding stays on one physical outlet; PIN sessions may switch among assigned outlets with PIN re-entry.

**Related:** [commercial-outlet-registry.md](../../commercial-outlet-registry.md), [cp-workforce-satellite-provision-sync.md](../../cp-workforce-satellite-provision-sync.md), [unified-auth-and-sessions.md](../../unified-auth-and-sessions.md), [docs/products/era-fnb-pos-web-ui-spec.md](../../../products/era-fnb-pos-web-ui-spec.md) §27

## Decision

| Topic | Decision |
|-------|----------|
| SoR | Orchestrator `workforce_fnb_staff_outlet_access` keyed by `employmentId` + `commercial_outlet_id` (F&B satellite commercial outlet code). |
| Projection | F&B `staff_outlet_access` keyed by `staffId` + `outletId`; **writes only** via `POST /api/internal/v1/staff-outlet-access/sync` with monotonic `revision`. |
| Legacy mirror | `StaffRoster.outletId` remains the **primary** outlet mirror, updated whenever projection sync runs. |
| Access check | `hasStaffOutletAccess(organizationId, staffRosterId, outletId)` is the single gate for PIN/card login, switch-outlet, and outlet-scoped ticket/data reads for PIN sessions. |
| Terminal | `POST /api/outlets/select` stays **403** for PIN sessions (no terminal rebind). PIN switch uses `POST /api/auth/pin/switch-outlet` with **full PIN re-entry**. |
| Management | Editable from orchestrator workforce employment UI and F&B `/admin/roster`; labor outlet APIs call orchestrator first with actor context, then CP pushes projection (no local-only writes). |
| Roster PIN save | Before any write, `POST /api/labor/roster` checks whether the payload would change an **existing** staff member’s outlets or primary mirror; if so, require `api:staff.outlets.manage` and the same actor rules as labor outlet APIs (manager scope, no self-edit, no admin target). Deny → **403** with `StaffRoster.outletId` and `staff_outlet_access` unchanged. PIN/name-only edits stay on roster write permission; **new** staff may receive an initial outlet. Orchestrator replace runs only after a permitted outlet mutation; CP **403** rolls back local projection and is **not** queued for elevated retry. |
| Orch retry | Pending per-staff sync stores F&B max `cpRevision` at queue time **and** the original actor (`employmentId` / `userId`); flush reuses that actor (never blind `elevated` after auth refusal). Flush skips replace when orchestrator reports `ORCH_REVISION_NEWER`. |
| Backfill revision | Orchestrator backfill returns per-row `revision`; F&B writes it to `staff_outlet_access.cp_revision` (including rows still at migration seed `0`) so the first roster sync is not falsely rejected as `ORCH_REVISION_NEWER`. |
| PIN guard §27.5 | Delivery inbox is organization-wide (no outlet column). Banquets, in-house, CRM guest search, and fiscal device list are documented PIN exemptions without outlet cookie. Reports X/journal/handover fall back to JWT outlet when cookie absent. |
| Migration | Idempotent backfill: one primary `staff_outlet_access` row per existing `staff_rosters.outlet_id`; orchestrator backfill can import F&B export via internal API. |

## Consequences

- Nest wiring: `WorkforceHubModule` imports `StructureModule` (for `FnbStaffOutletSyncService`) only via `forwardRef`, and `StructureModule` imports `SatelliteEventsModule` via `forwardRef`, matching other CP cycles (billing/admin). CI runs `npm run check:api-app-module-graph` after the API production build so `UndefinedModuleException` from module cycles is caught before merge.
- Internal F&B workforce routes (`v1/internal/workforce/fnb/*`) use `@ServiceAuth("controlPlaneOrSatellite")` with global `ServiceAuthGuard` (and `JwtAuthGuard` skip) — F&B `SATELLITE_EVENT_SERVICE_TOKEN` bearer is not parsed as a user JWT; token rotation uses `@era/satellite-kit/secrets`.
- New permission `api:staff.outlets.manage` (managers in scope of their own outlet assignments; org admins with `api:outlets.manage` manage all outlets).
- Event/SSE consumers must respect session `outletId` after switch (old outlet stream dropped client-side).
- PR 1б desktop login (2026-12-30, r4–r5 restore UX): while staff identity is unvalidated after restart, the UI polls `syncStaffSession` with backoff and on `online` (single loop; `reload` via ref so shell re-renders do not restart polling), then offers **Retry** / **Sign in again** (EndShift, keeps device binding and queued ops). Upgrade without persisted `deviceConnection` shows **connect** org, not an endless restore spinner. Empty display names fall back to role; missing name+role ends the session.
- PR 1б desktop login (2026-12-30): `POST /api/fnb/desktop/v1/pin` accepts `{ login, pin }`; PIN verified via orchestrator (same as web); session `outletId` is the **device-bound** outlet; `GET /api/fnb/desktop/v1/staff` requires a PIN staff session with roster permissions (legacy device-only list behind org setting `desktop.legacyStaffApiEnabled`, default off). Desktop does **not** switch outlets in-session (web uses `POST /api/auth/pin/switch-outlet` with full PIN re-entry); terminal binding stays on one physical outlet. Client persists resolved `baseURL` + org code for restart reconnect; on startup **`GET …/staff/session` runs even when policy/catalog refresh fails**; cached display identity is used only on network/5xx session responses for the same saved token and cleared on logout, `EndShift`, or revocation. UI blocks hall/checks/payments until staff identity is known after restart; 429 on session check is transient (session kept). Any staff-scoped HTTP **401/403** (desktop JSON or ticket `postStaff` ops) schedules session revalidation; permission-only denials do not clear the session. Revocation (403 `FORBIDDEN`), missing session (401), disabled staff/outlet, or unbound terminal (400 `TERMINAL_NO_OUTLET`) ends the staff session while keeping device registration and queued ops. Staff switch warning counts only sendable unsent lines (`courseNumber > 0`; course 0 hold stays `NEW`); «Отправить и выйти» uses the same fire path as send-all — **no extra LAN kitchen print when `serverOwnedKitchenPrint` is on** (server relay); legacy clients keep LAN print + relay fallback. Then opens switch when nothing sendable remains.

## Outlet alignment (F&B ops vs CP commercial)

Orchestrator **CommercialOutlet** codes and F&B **ops** `outlets.code` are related only after CP materialize sets `outlets.commercial_registry_code`. There is **no** code alias table: e.g. CP `FNB-DISKO` and ops `NAFTANI` are **different outlets** and must never be mapped to each other.

| Situation | Behavior |
|-----------|----------|
| Staff assigned on F&B ops outlet with no CP row | Keep assignments; show warning in F&B roster UI and in deploy backfill logs (`F&B_OPS_ONLY`). |
| CP assignment sync cannot resolve commercial code | Report `unmapped` per row; do not wipe other assignments; scoped delete only for outlets explicitly targeted by this sync payload. |
| CP-only commercial outlet (no F&B ops row yet) | Shown in orchestrator workforce editor; materialize creates ops row (no auto-create from staff UI). |

## Desktop login+PIN rollout (PR 1б, 2026-12-30)

1. Run read-only **`era-fnb-pos/scripts/cloud/fnb-desktop-staff-login-preflight.mjs`** on the target environment **before cutover** (must pass): zero active `staff_rosters` without `cp_employment_id`; zero **ACTIVE** `fnb_desktop_devices` without `outlet_id`. Re-run after data fixes and immediately before org-wide mode switch.
2. Deploy F&B server with desktop v1 pin/session/card + `desktop.legacyStaffApiEnabled` default **false**.
3. If legacy tills still need device-only `GET …/staff` + `staffId` PIN, set `desktop.legacyStaffApiEnabled` **true** temporarily per org.
4. Ship updated **era-fnb-desktop** clients (login + PIN, card, persisted reconnect + session restore/validation, `X-Fnb-Staff` on roster/session GET).
5. **Cutover:** after all field desktops are on the new client and preflight is clean, disable legacy (`desktop.legacyStaffApiEnabled` false) **before** enabling new mode org-wide by default.

Headers: device registration keeps `X-Fnb-Claim` (setup staff); PIN staff API uses **`X-Fnb-Staff`**.

## Deploy checklist (27.6)

1. Apply F&B migration `staff_outlet_access` + orchestrator `workforce_fnb_staff_outlet_access` (create-only migrations).
2. Run F&B deploy entrypoint: `prisma migrate deploy` (no `db push`); post-migrate script may POST export to orchestrator backfill — **skipped rows are expected** for F&B-only ops outlets until registered in CP.
3. **Register an F&B-only ops outlet in orchestrator** (required before CP can own staff assignments for that site):
   - Owner UI: **`/workspace/structure`** (Workspace → Structure) → add outlet for satellite **F&B POS** (`industry_fnb_pos` / `CommercialOutlet` with satellite key F&B).
   - CP path: **`StructureService`** persists the commercial row, then **`FnbOutletMaterializeService.materializeOutlet`** calls F&B **`POST /api/internal/v1/commercial-outlets/upsert`** (see [commercial-outlet-registry.md](../../commercial-outlet-registry.md)).
   - Existing CP outlets not yet on F&B: batch **`POST /v1/internal/structure/outlets/sync-fnb`** (service token).
4. Do **not** rename-map unrelated commercial codes to legacy ops codes; create a **new** `CommercialOutlet` when the business site is distinct.
5. Re-run orchestrator internal backfill or edit assignments in workforce UI after materialize; F&B staff assignments created before registration remain valid locally.