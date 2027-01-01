## Platform catalog gateway (API — industry satellites)

Auth: `Authorization: Bearer` (`SATELLITE_EVENT_SERVICE_TOKEN` or `CONTROL_PLANE_SERVICE_TOKEN`) + `X-Organization-Id`. Entitlement: `platform_reference_data` (skip locally: `REFERENCE_DATA_SKIP_ENTITLEMENT=1`). Calendar / FX / VÖEN proxy to data-hub `/registry/v1/*`. **ICD-10 is not proxied** — served in-process from `packages/satellite-kit/icd10`.

| Endpoint | Handler |
|----------|---------|
| `GET /platform/v1/catalog/calendar/:country/day` | `catalog-calendar.controller.ts` |
| `GET /platform/v1/catalog/calendar/:country/days` | `catalog-calendar.controller.ts` |
| `GET /platform/v1/catalog/calendar/:country/is-working-day` | `catalog-calendar.controller.ts` |
| `GET /platform/v1/catalog/calendar/:country/add-business-days` | `catalog-calendar.controller.ts` |
| `GET /platform/v1/catalog/fx/convert` | `catalog-fx.controller.ts` |
| `GET /platform/v1/catalog/icd10` | `catalog-icd10.controller.ts` — WHO ICD-10 2019 + RU/AZ titles in-process from `@era/satellite-kit/icd10/catalog` (not data-hub; `selectable=0` = all kinds) |
| `GET /platform/v1/workforce/policy` | `workforce-policy.controller.ts` |
| `GET/POST /platform/v1/workforce/employments` | `workforce-employments.controller.ts` — list/detail include active `roleBindings` (⋯ Reprovision + satellite filter) |
| `GET/PUT /platform/v1/workforce/employments/:employmentId/fnb-outlets` | `workforce-fnb-staff-outlet.controller.ts` — CP SoR for F&B multi-outlet assignments; pushes projection via `FnbStaffOutletSyncService` ([ADR fnb-staff-multi-outlet-access](../../adr/fnb/common/fnb-staff-multi-outlet-access.md)) |
| `GET/POST /v1/internal/workforce/fnb/*` | `workforce-fnb-staff-outlet-internal.controller.ts` — service token: `registry-ops-codes`, `staff-outlet-access/replace`, backfill |
| `GET/POST/PATCH /platform/v1/workforce/absences/*` | `workforce-absences.controller.ts` |
| `GET/POST/PATCH /platform/v1/workforce/vacation-plans/*` | `workforce-vacation-plans.controller.ts` — department submit → HR approve; event `WORKFORCE_VACATION_PLAN_APPROVED` (Finance mirror HEADLESS — no local table yet) |
| `GET/POST /platform/v1/workforce/personnel-orders/*` | hire/transfer/terminate/LEAVE_ANNUAL printable orders + templates + `POST …/templates/preview-pdf` + cancel + PDF; `GET/PATCH …/personnel-orders/settings` → `settings.workforce.requireOrderIssuedBeforeTerminate` — [ADR cp-personnel-orders](../../adr/cp-personnel-orders.md); wave 4 [evrostar-wave-4](../../runbooks/evrostar-wave-4.md) |
| `GET/POST /platform/v1/workforce/staff-schedule/*` | ştat cədvəli revisions (occupied/vacant snapshot) + approve + PDF |
| `GET /platform/v1/workforce/holding-directory?holdingId=` | Federated HR people (paginate by person); holding ∩ OWNER/HR_MANAGER orgs; STANDALONE only |
| `GET /platform/v1/workforce/persons/:globalPersonId/employments` | Person card; `holdingId` optional — omit unions OWNER/HR_MANAGER STANDALONE memberships (dual-VÖEN without Holding) |
| `GET …/security/audit?holdingId=` | Optional union of visible HR org audit rows |
| `POST …/timesheets/:id/autofill\|sync-absences\|approve` `PATCH …/entries/batch` | autofill and batch stop at Asia/Baku today; autofill, sync, and approve drop future cells that are not an absence lock; sync-absences writes APPROVED leave for the whole month including future days; skip APPROVED cells; empty month approve → 400; emits `WORKFORCE_TIMESHEET_APPROVED` with row `type` |
| `GET /platform/v1/workforce/roster/preview?year=&month=&placeId=&orgUnitId=` | Read-only person × day plan grid plus `persons` display names; no timesheet write |
| `POST …/timesheets/:id/materialize-roster` | **410** `ROSTER_MATERIALIZE_RETIRED` — plan is not copied into timesheet cells |
| `GET/POST/PATCH /platform/v1/workforce/places\|shift-types\|shift-cycles\|brigades\|shift-assignments` + `PUT/DELETE day-overrides` + `POST roster/ensure-defaults` | CP-WF-ROSTER-01 labor constructor; PATCH brigades/:id name only (no employmentIds) |
| `POST /platform/v1/workforce/brigades/transfers` | Dated move/join (`employmentIds`, `toBrigadeId`, `effectiveFrom`, optional `fromBrigadeId`) — [cp-workforce-brigade-membership](../../adr/cp-workforce-brigade-membership.md) |
| `POST /platform/v1/workforce/brigades/leaves` | Close open membership as of Baku day |
| `GET /platform/v1/workforce/brigades/:id/members?asOf=` | As-of roster for one brigade |
| `GET /platform/v1/workforce/brigade-memberships?employmentId=&brigadeId=&from=&to=&page=&pageSize=` | Membership history |
| `POST /platform/v1/workforce/attendance/punches` | **Public** device ingest (`att_*` Bearer, optional HMAC + Nest `rawBody`) — CP-WF-ATT-01; Zod `@era/contracts` batch; optional lat/lng → Wave 9 review flags |
| `GET …/attendance/floor?date=&orgUnitId=&placeId=` | Live floor board + suspicious queue — CP-WF-FLOOR-01 |
| `GET …/attendance/punches/:id` + `POST …/punches/:id/accept` | Punch + journal; ACCEPT sets `reviewStatus=ACCEPTED` (immutable raw) |
| `GET/POST …/attendance/devices\|identities\|punches` + `POST rebuild\|import-csv` | HR admin; rebuild body or `?from&to`; CSV/xlsx; nightly cron Asia/Baku 00:15; rebuild skips `SUSPICIOUS`; Wave 10 minute buckets + BREAK_START/END |
| `POST …/timesheets/approve` | **410** `TIMESHEET_USE_MONTH_APPROVE` (cherry-pick retired) |
| `GET/POST /platform/v1/workforce/scope/*` | `workforce-org.controller.ts` |
| `GET/POST/PATCH/POST archive /platform/v1/workforce/org-units/*` | `workforce-org-units.service.ts` + controller |
| `GET/POST/PATCH/POST archive /platform/v1/workforce/positions/*` | `workforce-positions.controller.ts` — `?orgUnitId=` / `?status=`; archive rejects active employments |
| `PATCH /platform/v1/workforce/employments/:id/reprovision` | `workforce-provision.service.ts` — optional `satelliteKeys` replaces per-person access (revoke + `STAFF_DEACTIVATED` / upsert `HIRE_DEFAULT` + `STAFF_PROVISIONED`); omitted = classic fan-out; `LOGIN_REQUIRES_BINDING` only when login/pin sent with no bindings **and** `satelliteKeys` omitted; empty `satelliteKeys` does not throw; `LOGIN_TAKEN` via `assertSatelliteLoginAvailable`; partial unique index on `(organization_id, lower(satellite_staff_login))` for ACTIVE |
| `GET/PUT/DELETE /platform/v1/workforce/role-templates/*` | `workforce-role-templates.controller.ts` |
| `GET /platform/v1/workforce/security/overview` | summary widgets only (small tails) |
| `GET /platform/v1/workforce/security/bindings` | paginated bindings (`page`/`pageSize`, search, orgUnit, position, satellite, role, provisionState) + MDM `persons` map |
| `GET /platform/v1/workforce/security/audit` | paginated audit |
| `GET/POST /platform/v1/workforce/manual-grants/*` (+ `POST :id/restore`) | `workforce-manual-grants.controller.ts` — list: `employmentId`, `satelliteKey`, `revoked`, `search`, `page`, `pageSize` → `{ items, total, page, pageSize }` |
| `GET /platform/v1/workforce/export/*` | `workforce-export.controller.ts` |
| `POST /platform/v1/workforce/import/roster` | `workforce-import.controller.ts` — CSV/xlsx hire (dryRun); empty satellites = headcount; `ADDITIONAL` = second job, no seat |
| `POST /platform/v1/workforce/import/absences` | `workforce-import.controller.ts` — CSV/xlsx absences (dryRun); `staffCode`/`globalPersonId` |
| `POST /platform/v1/workforce/import/org-structure` | `workforce-import.controller.ts` — CSV/xlsx units+positions upsert (dryRun); no deletes |
| `GET /platform/v1/workforce/migration` | `workforce-migration.controller.ts` — nine-step status + prior-step warning |
| `POST /platform/v1/workforce/migration/:stepId/preview` | dry-run one pack step (CSV/xlsx); year-grid → 400 no write |
| `POST /platform/v1/workforce/migration/:stepId/apply` | apply one pack step; leave = APPROVED + ISSUED `source=import`; salary/vacation via Finance opening |
| `POST /platform/v1/workforce/migration/:stepId/skip` | mark skippable step unused; org-structure → 400 |
| Web `/workspace/workforce/security` | matrix + seats; **ACTIVE positions only**; optimistic cell save (no full reload); client filters (search, org unit `{ items }`, position, satellite, access state); deep-link `?orgUnitId=` / `?positionId=`; SSOT `@/lib/workforce-satellites` |
| Web `/workspace/workforce/security/grants` | manual grants; server page + `satelliteKey`/`revoked`/`search`; client org/position/role on page; status default Active (`revoked=false` = `revokedAt` null). One active grant per employment + satellite + role; a second POST is `409 GRANT_ALREADY_ACTIVE` |
| Web `/workspace/workforce/security/bindings` | server-paginated bindings (not overview); person column; filters parse org-unit `{ items }` + provisionState |
| Web `/workspace/workforce/security/audit` | audit log |
| Web `/workspace/workforce/org-structure` | drill-down to positions (`?orgUnitId=`) + xlsx/csv import; manager + `unitKind` — CP-WF-ORG-01 |
| Web `/workspace/workforce/positions` | filters + archive; drill-down to employments (`?positionId=`); optional `jobId` + `parentPositionId` |
| Web `/workspace/workforce/job-architecture` | grades + jobs CRUD — CP-WF-JOB-01 (API until UAT) |
| Web `/workspace/workforce/org-chart` | read-only tree `mode=units\|positions\|people` — CP-WF-JOB-01 |
| Web `/workspace/workforce/group` (+ `/persons/:id`) | Federated HR directory + person card; mutate via org switch — CP-WF-GROUP-01 |
| Web `/workspace/workforce/employments` | hire; employee card; Login & access per-person satellite checkboxes (any non-terminated employment); provisionState Sync failed badge + eventual-sync hint; server page/filters (status/org/position/satellite); SSOT `@/lib/workforce-satellites` |
| Web `/workspace/workforce/absences` (+ `/[id]`) | Period presets (month-to-today, this month, ±30 days, custom); overlap filter |
| Web `/workspace/workforce/vacation-plans` | list/create/submit/approve/reject |
| Web `/workspace/workforce/personnel-orders` | create/issue/cancel/PDF + HTML templates + terminate gate checkbox (settings PATCH) |
| Web `/workspace/workforce/staff-schedule` | revisions submit/approve/PDF |
| Web `/workspace/workforce/timesheets` | full-month grid; future cells visible, hand/batch/autofill stop at today; sync absences fills approved leave including future days |
| Web `/workspace/workforce/places` | labor places CRUD (CatalogField) + geofence radius/grace/allowOutside — CP-WF-ROSTER-01 / CP-WF-FLOOR-01 |
| Web `/workspace/workforce/shifts` | shift types + seed defaults; local subnav |
| Web `/workspace/workforce/shifts/cycles` | shift cycles table |
| Web `/workspace/workforce/shifts/brigades` | as-of roster + transfer/leave modal + membership history (SCREEN, not SHIPPED) — ADR `docs/adr/cp-workforce-brigade-membership.md` |
| Web `/workspace/workforce/shifts/assignments` | assignment register (place, cycle, dates); not shown on the month plan canvas |
| Web `/workspace/workforce/roster` | plan grid for employments with a shift assignment this month; coverage gaps; same-day conflict mark; assignment modal; no timesheet write |
| Web `/workspace/workforce/plan-fact` | read-only plan vs timesheet fact, 1st through today, exceptions by default; cells with `source=roster_plan` are not fact |
| Web `/workspace/workforce/floor` | live floor board + suspicious accept queue — CP-WF-FLOOR-01 (API until UAT); pending-request cards wave 12 |
| Web `/workspace/workforce/requests` | HR queue: submitted absences / hourly / advances + announcements — CP-WF-SELF-01 |
| Web `/workspace/me` | Employee phone cabinet (own employment) — CP-WF-SELF-01 (API until UAT) |
| Web `/workspace/workforce/employments` fitness zone | Wave 13 fitness upload/download on employment card — CP-WF-FIT-01 (API until UAT); floor `FITNESS_ISSUE` |
| `GET/PATCH /platform/v1/workforce/fitness/policy` | Org `requiredKinds` + `criminalRecordFreshnessDays` |
| `GET/POST /platform/v1/workforce/employments/:id/fitness` | List + attach fitness file (quota + disk key) |
| `GET /platform/v1/workforce/employments/:id/fitness/:kind/file` | HR download; not on self cabinet |
| Web `/workspace/workforce/attendance` | punches (UNMAPPED/OPEN queue), rebuild, CSV; local subnav — CP-WF-ATT-01 |
| Web `/workspace/workforce/attendance/devices` | devices table + add device (token once) |
| Web `/workspace/workforce/attendance/identities` | personRef → employment identities |
| Web `/workspace/workforce/export` | export + import roster/absences (xlsx/csv) |
| Web `/workspace/workforce/migration` | CP-WF-MIG-01 nine-step pack wizard (SCREEN, not SHIPPED) |
| BFF `/api/platform/workforce/*` | `apps/web/app/api/platform/workforce/[[...path]]/route.ts` |
| BFF `/api/platform/mdm/workforce/*` | `apps/web/app/api/platform/mdm/workforce/[[...path]]/route.ts` — JWT + `x-service-token` (`ORCHESTRATOR_INTERNAL_SERVICE_TOKEN`); injects `organizationId` query |
| `PATCH /internal/v1/workforce/employments/:id/finance-link` | `workforce-registry.controller.ts` — Finance hire-mirror write-back (`financeEmployeeId` on `WorkforceEmployment` + assignments); Bearer `CONTROL_PLANE_SERVICE_TOKEN` / internal token |
| `GET /platform/v1/workforce/timesheets?year=&month=&page=&pageSize=` | Month grid; employment pagination; `employmentOptions` for batch (full ACTIVE roster); `calendar` from data-hub AZ days; `norms` fact vs weekly-hours regime (null hours → no invented norm) |
| `GET/PUT /platform/v1/workforce/hr-settings` + `PUT …/hr-settings/routes` | Org weekly hours, advance caps, pay day, employee/manager/HR submit flags; approval routes with audience, over-limit, MANAGER_CHAIN / POSITION_HOLDER / MATRIX_MANAGER / GRADE_AT_LEAST — [ADR cp-workforce-hr-routes](../../adr/cp-workforce-hr-routes.md) + [job-architecture](../../adr/cp-workforce-job-architecture.md); UI `/workspace/workforce/hr-settings` |
| `GET/POST/PATCH/POST archive /platform/v1/workforce/grades` | Grade catalog — CP-WF-JOB-01 |
| `GET/POST/PATCH/POST archive /platform/v1/workforce/jobs` | Job catalog — CP-WF-JOB-01 |
| `PATCH /platform/v1/workforce/employments/:id/reporting` | Solid + matrix manager — CP-WF-JOB-01 |
| `GET /platform/v1/workforce/org-chart?mode=` | Org chart nodes — CP-WF-JOB-01 |
| `GET /platform/v1/workforce/employments/:id/pay-snapshot` | Contract gross and last posted net from Finance (not stored on employment) |
| `GET /platform/v1/workforce/export/cadre` | One-way cadre xlsx; FIN and ID series/number are access-logged |
| `POST /platform/v1/workforce/requests/on-behalf` | Unit manager files a request when `allowManagerSubmit` is on |
| `PATCH /platform/v1/workforce/employments/:id/cadre` | `contractEndDate`, `workRegime`; list SAA display + full FIN (`WORKFORCE_HR_FIN_LIST`) |
| `GET/PUT /internal/v1/mdm/persons/:personId/identity-documents` | ID card / passport ciphered in MDM (`PersonIdentityDocument`) |
| `POST /platform/v1/workforce/absences/:id/correct` + `POST …/cancel` | Approved absence: correction is a new SUBMITTED row; cancel needs a reason. Vacation plan `POST …/correct` snapshots lines and returns DRAFT; `POST …/cancel` |
| `POST …/timesheets/:id/autofill` | Chunked autofill + audit `TIMESHEET_AUTOFILL` |
| `GET /internal/v1/workforce/owners/:ownerUserId/assignments` | `workforce-registry.controller.ts` — S2S assignment list |
| `GET /internal/v1/workforce/organizations/:organizationId/assignments` | `workforce-registry.controller.ts` — S2S org assignments |
| `GET /internal/v1/workforce/organizations/:organizationId/picker` | `workforce-employment-picker.controller.ts` — S2S active employments for a satellite staff picker (name only; hotel `/api/housekeeping/personnel`) |
| `GET /v1/admin/mdm/persons` | `admin-mdm.controller.ts` — paginated directory (FIN/DOB/name/phone filters) |
| `GET /v1/admin/mdm/persons/dedup`, `POST …/dedup/dismiss` | suspected duplicates (ten hotel rules); UI `platform…/mdm/persons/dedup` |
| `POST /v1/admin/mdm/persons/lookup-by-fin\|resolve\|merge` | super-admin write; resolve polishes phone via `normalizePersonPhone` |
| `POST /internal/v1/mdm/persons/ops-profile/batch` | `mdm.controller.ts` — workforce batch display (+ `hrProfile` when grant allows) |
| `GET/PATCH /internal/v1/mdm/persons/:id/hr-profile` | `mdm.controller.ts` — grant-gated PersonHrProfile + PersonAddress |
| `POST /internal/v1/mdm/persons/workforce-resolve` | `mdm.controller.ts` — hire intake |
| `POST /portal/v1/mdm/access/session` | `mdm-consent-portal.controller.ts` |
| `GET /portal/v1/mdm/access/requests` | `mdm-consent-portal.controller.ts` |
| `POST /portal/v1/mdm/access/requests/:id/decide` | `mdm-consent-portal.controller.ts` |

Module: `platform/catalog/catalog-gateway.module.ts`. Client in satellites: `@era/satellite-kit` `platform-catalog.client.ts`.

See ADR: `docs/adr/platform-trial-hierarchy.md`, `docs/adr/orchestrator-workspace-launcher.md`, `docs/adr/orchestrator-platform-integration-gateway.md`.
