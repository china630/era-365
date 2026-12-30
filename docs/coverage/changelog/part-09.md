| Date | Change |
|------|--------|
| 2026-12-30 | PR7 r5 @`a371fe5e5` ([#261](https://github.com/china630/era-365/pull/261)): calendar sync ERROR preservation + tests **4**; jest **306**; COVERAGE/IM/PRM closeout. AC-CRM-TENANT **🟡**. `check:acceptance` + `:strict`. |
| 2026-12-30 | PR7 r4 @`5f679a750` ([#261](https://github.com/china630/era-365/pull/261)): drop worker org cache; pool once per tick; safe `lastError`; rebind test **2**; jest **302**; `tsc`/`build`; IM/PRM/COVERAGE closeout. AC-CRM-TENANT **🟡**. Gate/Pilot/`crm.yaml` untouched. `check:acceptance` + `:strict`. |
| 2026-12-30 | PR7 worker isolation @`1e8975d5d` ([#261](https://github.com/china630/era-365/pull/261)): SHARED per-org worker try/catch; connection secret errors; `crm-worker-shared-isolation.spec.ts` **6**; `email.poller.ts` nest guard; COVERAGE/IM/PRM/Sprint closeout. AC-CRM-TENANT **🟡**. Gate/Pilot/`crm.yaml` untouched. `check:acceptance` + `:strict`. `era-readiness-matrix` N/A. |
| 2026-12-30 | PR7 NO-GO fixes ([#261](https://github.com/china630/era-365/pull/261)): ICS routing `webhookSecret`; SHARED workers orch pool only; challenge restored; nest worker scan; `npm run build` era-crm. Docs/coverage refresh. Stay 🟡. |
| 2026-12-30 | PR7 review @`752cce28a` ([#261](https://github.com/china630/era-365/pull/261)): cookie/ICS/workers/guard fixes; Postgres **6** + idle **5**; `crm-integration.yml`; merge master; acceptance closeout refresh. Stay 🟡. Gate/Pilot/`crm.yaml` untouched. `check:acceptance` + `:strict` PASS. |
| 2026-12-30 | PR7 CRM tenant bind ([#261](https://github.com/china630/era-365/pull/261)): Nest `bridge.ts` + generated + integrations + workers ALS; SSO `resolveOrchestratorStaffUserIdByEmail`; `check:nest-request-tenant` era-crm **enforce**; Postgres integration + CI. COVERAGE `UNIFIED-AUTH-01` / `CRM-TENANT-01`; IM/PRM/Sprint closeout — stay 🟡. Gate/Pilot/`crm.yaml` untouched. `check:acceptance` + `:strict`. `era-readiness-matrix` N/A. |
| 2026-12-30 | PR #256 r6 review pass (`8dc58700f`): merge `master` `efe7c0358`; ADR `era-fnb-server-kitchen-fire` **Accepted** 2026-12-30. SCREEN — not SHOW. **No Scaffold ✅**. Gate/edition yaml unchanged. |
| 2026-12-30 | PR #256 r5 closeout (`8dc58700f`): monotonic `relayDeliverySeq`; desktop unreachable-only-before-send; acceptance checklist 1–6. SCREEN — not SHOW. **No Scaffold ✅**. Gate/edition yaml unchanged. `check:acceptance` + `:strict` PASS. |
| 2026-12-30 | PR #256 r4 closeout (`ea771f796`): §23.3.8 `printer_unreachable` auto-retry only; desktop `deliverySeq` ack; migration `20261230250000`; IM/PRM/Sprint synced. SCREEN — not SHOW. **No Scaffold ✅**. Gate/edition yaml unchanged. `check:acceptance` + `:strict` PASS. |
| 2026-12-30 | PR #256 review FNB-WEB-PR3 closeout (`87af826a7`): blocked-fire idempotency, migration `20261230240000`, precheck `printerConfigured`, §23.3.8 auto-retry, print-queue i18n. SCREEN — not SHOW/SHIPPED. **No Scaffold ✅**. Gate/edition yaml unchanged. `check:acceptance` + `:strict` PASS. |
| 2026-12-30 | PR #256 r2 FNB-WEB-PR3 closeout (`3d9a9abb4`): structured kitchen relay, desktop 0.2.0, catalog v9, claim-once print-relay, follow-up migrations. SCREEN — not SHOW/SHIPPED. **No Scaffold ✅**. Gate/edition yaml unchanged. `check:acceptance` + `:strict` PASS. |
| 2026-12-30 | PR #256 FNB-WEB-PR3 closeout (`025eb3e51`): COVERAGE actors; IM/PRM/Sprint/UI board; relay integration test; §23 UI SCREEN — not SHOW/SHIPPED. **No Scaffold ✅**. Gate/edition yaml unchanged. `check:acceptance` + `:strict` PASS. |
| 2026-12-30 | PR #254 merge `6caf248a9`: master #255 FNB-WEB-PR1 into kit PR; COVERAGE fnb UNIFIED-AUTH **#254+#255**. Industry/Fnb sprint closeout. AC-* **🟡**; gate/sell/`*.yaml` unchanged. `check:acceptance` + `:strict` PASS. |
| 2026-12-30 | PR #253 post-#252 merge: clinic `check:nest-request-tenant` **enforce** (`era-clinic.json`, `withLisTenant` + kit trusted handlers); restore Nest controller cases in `clinic-shared-tenant.integration.spec.ts` (portal + staff **401**). Stay 🟡. `check:acceptance` + `:strict`. |
| 2026-12-30 | PR #253 NO-GO @19f85e9: `/print/extra-ticket` keeps `enterRequestTenant` (branding/catalog/stay ALS); `extra-ticket-print-tenant.spec.ts` + Nest `clinic-shared-tenant-entrypoints.spec.ts` (legacy procedure-validate **400** Zod, booking tenant); post-bind catalog ensure non-fatal; module maps booking + public routes; Next build; `@types/express`. Stay 🟡. `check:acceptance` + `:strict`. |
| 2026-12-30 | PR #253 clinic SHARED tenant binding: strict staff Nest ALS, `nest-public-routes.md`, `resolveClinicPoolOrganizationId`, Nafta sole-pool compat (booking + hotel procedure-validate), stale pool cache, integration **10** tests; hotel sends `organizationId`. COVERAGE `UNIFIED-AUTH-01` / CLI-BOOKING-01 / CLI-PORTAL-V2; IM `AC-CLI-TENANT` + Industry `AC-CLI-AUTH-UNIFIED` deepen — stay 🟡. Gate/Pilot/`clinic.yaml` untouched. `check:acceptance` + `:strict`. `era-readiness-matrix` N/A. |
| 2026-12-30 | PR #254 merge `43e0efa8e`: master #253 clinic SHARED tenant into kit PR; COVERAGE `UNIFIED-AUTH-01` PR #253+#254. Industry/clinic sprint/PRM. AC-* **🟡**; gate/sell/`*.yaml` unchanged. Clinic jest + `check:nest-request-tenant` PASS. |
| 2026-12-30 | PR #252 `cee883b44` acceptance closeout: COVERAGE fnb UNIFIED-AUTH-01; Industry IM/PRM notes; route scanner (CRM 68 / construction pathless / bank 56 proxies). **No Scaffold ✅** / Gate/Pilot/`*.yaml`. `check:acceptance:strict` PASS. |
| 2026-12-30 | PR #252 port-plan PR2: shared `check:nest-request-tenant` (per-handler + post-login gap; F&B enforce); `check:bridge-tenant-bind` restored; ADR enroll notes. UNIFIED-AUTH-01 fnb COVERAGE + Industry IM/PRM closeout. **No Scaffold ✅** / Gate/Pilot/`*.yaml` sell change. `check:acceptance` + `:strict` PASS. `era-readiness-matrix` N/A. |
| 2026-12-29 | Clinic CLI-57 PR #242: checkout civil day paid «+» morning slot cap uses `ProcedureType.durationMin` via snapshot `procedureDurationMinByCode` + `checkout-morning-stay-cap.pure` (tenant `dayStartHour` on snapshot; unit server/UI parity 60-min); `/sanatorium` care-team callback memoized. Stays **SCREEN**. AC-CLI-ASSIGN 🟡. **No Scaffold ✅**. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A. |
| 2026-12-29 | FNB-09 prod hotfix: `getSatelliteSession` re-enters `enterRequestTenant` so SSO staff requests keep Prisma tenant org (`/select-outlet` / `/api/outlets`); F&B Nest `onSatelliteBoot`; sibling industry Nest mains (retail, wholesale, logistics, construction, auto, bank, bank-dbo) align boot hydrate. Test `fnb-session-request-tenant.spec.ts`. No Scaffold ✅ / Gate change. |
| 2026-12-29 | FNB-DESKTOP-01 **0.1.5**: unified standalone staff login (`X-Era-Standalone-Auth`, BFF token JSON, Go parse); release CI runs `wails3 generate bindings` (fixes post–PR #236 Vite `eventcreate` miss). UNIFIED-AUTH-01 desktop actor. Status API/SCREEN — UAT unsigned; exe needs `fnb-desktop-release` dispatch. **No Scaffold ✅** / Gate/Pilot/`fnb.yaml` unchanged. `era-readiness-matrix` N/A. |
| 2026-12-28 | FNB-09 + CP-STRUCTURE/CP-OUTLET: F&B CP→sat commercial outlet materialize (3А) create/update/delete (ops `active: false`); SHARED `/select-outlet` errors; backfill skips `RESTAURANT`. Status API/SCREEN — not SHOW/SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-12-28 | Desktop UI 80% root rem scale on `master`: `html { font-size: 12.8px }` SSOT `@era/satellite-kit/ui/era-desktop-root-scale.css`; ops `body { font-size: 1rem }`; `text-[Npx]` → rem + `lint:no-text-px`; lab/fnb inline root where `@import` invalid; shell-parity `12.8/16` + `support` slot. No Scaffold ✅ / sell rollups unchanged. |
| 2026-12-23 | FIN-SKU-MAP-01 + FIN-02: hotel/clinic unknown qty SKU parks + mapping UI; day doc posts money/known lines; AC-FIN-DAY stays 🟡 (no negative-path UAT); sell/`ga` unchanged |
| 2026-09-01 | Hotel middleware UTF-8-encodes `x-user-login` / `x-user-fullname` so Cyrillic/Azerbaijani staff names do not crash Edge `Headers#set`. |
| 2026-09-01 | CP-WF-EMP-01: Login & access copy org ID + Open satellite `/login?organizationId=`; hotel staff-provision ensure Role; clinic card/import polish + kit login formExtras after password. Status API where previously API. |
| 2026-09-01 | HOT-FO-03: door+overlap auto-share (assign/import) + ops backfill; room plan parallel lanes require `shareEligible` (no paint safety-net). Status API — not SHIPPED. |
| 2026-09-01 | HOT-FO-03: room plan N lanes without overlay + per-night vacated-bed reuse; HOT-06 overlay inject into EW app windows. Status API / HEADLESS — not SHIPPED. |
| 2026-09-01 | CP-WF-EMP-01: employments ⋯ Login & access (`emp-{staffCode}` + satellite roles, the staff PIN set by the administrator). Status API — not SHIPPED. |
| 2026-08-31 | CP-WF-TS harden: APPROVED cells immutable; cherry-pick approve 410; empty approve 400; absence cancel unlock + sync reconcile; Finance UI link-only + EN banner; vacation multi-line + status gates. Status API — not SHIPPED. |
| 2026-08-31 | CP-WF-TS-01 month grid is CP attendance SoR (Finance 409 `TIMESHEET_MASTER_IS_CP` when `platform_workforce`); VAC/ORD/STAT table+modal; ABS table header + CatalogField. Status API — not SHIPPED (no UAT-SMOKE). |
| 2026-08-31 | CLI-WF-PWD-01 clinic `/account/password`; hotel/fnb STAFF_PROVISIONED scrypt + tenant; other satellites documented as no local login fan-out. |
| 2026-09-01 | Step 5 Finance: Employee `birthDate` map; drop `patronymic`; MDM parts read-through (`personDisplayFromOpsProfile`); hire/edit/opening-balance `middleName` → MDM; ƏMAS prefill from parts; backfill script before migrate. |
| 2026-09-01 | Step 2 orch: workforce hire/card + roster CSV parts; super-admin MDM directory columns; Nafta HR Tam adı → canon parts; STAFF_PROVISIONED fullName from MDM compose. |
| 2026-09-01 | ORCH-MDM-02/03: MDM person name parts (`firstName`/`middleName`/`lastName` ciphers + fullName denorm); resolve dual-write + fill-not-clear; ISO nationality; ops-profile returns parts. Backfill script after migrate. UI directory still step 2. |
| 2026-08-29 | ORCH-MDM-04: super-admin persons directory; CP-WF-EMP-01 employee card + filters; CP-WF-POS-01 archive + drill-down. |
| 2026-08-28 | CLI-25: patient card timeline/history collapse Appointment+Visit to one «Приём» row (slot date, `/visits/[id]`). |
| 2026-08-28 | CLI-48: `#21` attending doctor = one Visit on check-in from `#27` `wo:doctor:{id}` (not a PatientRef field). |
| 2026-08-28 | CLI-48: `#21` re-import updates latest episode any status (dates/status/room/stay); no clinic wipe. |
| 2026-08-28 | CLI-48: `#21` past `checkOut` (Asia/Baku) → episode `IMPORTED_CLOSED` + `closedAt`; live checkout stays `CLOSED`. |
| 2026-08-28 | CLI-48 / CLI-MDM-02: clinic `#21` cutover links MDM via hotel stay (`GET /api/internal/v1/stays/by-external-ref`) then `linkPersonIdentity`; re-import keeps existing `PatientRef.globalPersonId`. |
| 2026-08-28 | ORCH-MDM-03: MDM person core `sex` (MALE/FEMALE/UNKNOWN, no OTHER) + `birthDate`; resolve/ops-profile SoR; hotel/clinic ops cache. CLI-28 note. |
| 2026-08-28 | Clinic quota import: ProgramInstance `@@unique([organizationId, episodeId])`; kit tenant findUnique no longer invents a missing compound unique for 1:1 FKs (CLI-48). CP-TENANT-01 stays API. |
| 2026-08-22 | HOT-HK-05 linen/deep policy SCREEN; sheet duty + needed-by; still not SHIPPED. |
| 2026-08-21 | Fail-closed tenant filter (no unbound default; stamp+mismatch reject); User.phone unique per org; runCronForEachTenant; check:satellite-raw-sql. Bank CAP-NFR-TOPO: same ladder as hotel (pool not built, not a special ban). CP-TENANT-01 stays API; AC-*-TENANT stay 🟡 |
| 2026-08-21 | Clinic scheduling time layers ADR: occupancy vs per-type resource gap vs patient rest vs pair rules; UFF gel 5/0/15; SOFT nurse ≠ cabin gap. CLI-26/30 stay SHIPPED; schema split not built |
| 2026-08-21 | Clinic time layers shipped: ProcedureType.resourceGapMinutes/patientRestMinutes; occupying-tail; SVC-ULTRAFONOFOREZ-GEL; SatAdmin three numbers |
| 2026-08-22 | Nafta ops: gel occupancy 10 (not 5); UFB 1→5; laser/darsonval gap 0; paraffin cycle 20; physio 09–17; 4-chamber 08–18 women AM/men PM; Solux 4 units from 24.08 |
| 2026-08-18 | UI waves A–C: DBO `/open-api` + orch placement page (NONE→SCREEN); HOT-06 + BANK-REF-01 HEADLESS; thin-satellite MDM re-audit. Demo/TE unchanged. |
| 2026-08-18 | UI Coverage Board: `docs/acceptance/UI-COVERAGE-BOARD.md` joins PRM UI + COVERAGE actors + NONE holes. Status=`API` + actor Y = SCREEN (not «no UI»). Sell still Product-Readiness only. |
| 2026-08-18 | Green Scaffold BE Wave 8: vendor leftovers (FISCAL / WA / VOEN) stay out of their product BE rollup (Hotel INT). Same-day owner revert: AC-DBO-OPEN + AC-CP-TOPO stay **in** Bank DBO / Platform BE rollup as 🟡 — playbook `docs/acceptance/BE-OPEN-AND-TOPO-RETURN.md`. No SHIPPED / no edition ga / no SaaS pool sell |
| 2026-08-17 | Green Scaffold BE Wave 7 (Platform): AUTH/BILL/MDM/WF/SA/INT/BIND/CFG Scaffold ✅ + `cp-*-negative.spec.ts`; AC-CP-TOPO stays 🟡; Platform Product-Readiness Scaffold BE stays 🟡; edition `mvp` / no SHARED pool sell |
| 2026-08-17 | Wave 0 Green BE residual registers + DBO Readiness honesty (no Scaffold flips) |
| 2026-08-17 | Waves 9–18 topology closeout: fail-closed module gates + prod refuses ERA_DEV_UNLOCK; CRM ops assertEntitled spot-check; clinic two-org UAT outline + pending signoff stub; PlacementJob Prisma+admin API+host agent+slice stub (CP-PLACE-01 → API); SHARED↔ONPREM REJECTED negative test; bank CAP-NFR-TOPO stays DECLARED; live SHARED pool ops Not built; AC-CP-TOPO 🟡 not Scaffold ✅; edition platform mvp; no false SHIPPED |
| 2026-08-17 | Wave 8 launcher URLs: `GET /v1/satellites/launch-url` prefers SatelliteEndpoint; NEXT_PUBLIC_* local-dev fallback only; CP-LAUNCH-01 API (not SHIPPED; no UAT) |
| 2026-08-17 | Waves 5–7 topology: Finance Nest orch URL/token via kit (CONTROL_PLANE_URL bootstrap-only); Sync pushes optional deploymentTopology+edition into runtime-config; docs/compose hygiene; CP-CFG-01 stays API; CP-PLACE-01 / AC-CP-TOPO unchanged; no SHIPPED / no edition ga |
| 2026-08-17 | Wave 3 topology: product call sites use `satelliteOrganizationId()` / `resolveSatelliteOrganizationId()` (SSO, billing-snapshot, bank BFF, kit clients); drop hotel/clinic env aliases in kit; CP-BIND/CP-TENANT stay API; AC-*-TENANT stay 🟡 |
| 2026-08-17 | Wave 2 topology runtime-config: thin industry (retail/crm/auto/construction/wholesale/logistics) + bank/dbo/bank-core Nest `POST/GET …/runtime-config` + instrumentation boot; CP-CFG-01 stays API (not SHIPPED) |
| 2026-08-17 | Wave 1 topology env: bank/dbo/bank-core bind HTTP + Sync `industry_banking` in INDUSTRY_SATELLITE_KEYS; CP-BIND-01 API; CAP-NFR-TOPO stays DECLARED |
| 2026-08-17 | Tenancy + Nafta gates wave: remaining satellites organizationId (retail/crm/auto/construction/wholesale/logistics/bank); fail-closed entitlement + cron skip on Nafta (hotel/clinic/fnb/finance); Sync activeModules in runtime-config; AC-*-TENANT 🟡; no SHARED pool / Placement |
| 2026-08-17 | B7 bank tenancy: CP-TENANT-01 covers bank/dbo/bank-core organizationId + kit filter; AC-BANK-TENANT 🟡; SHARED bank pool still forbidden |
| 2026-08-17 | Orch missing-screens wave: SuperAdmin org catalog/referrals/landing; owner billing invoices/orders; workforce vacation/orders/ştat/timesheets UI (status API, not SHIPPED) |
| 2026-08-17 | CP-LIC-01: topology license defaults (SHARED trial / DEDICATED+ONPREM perpetual) + super-admin perpetual / ± months; PlacementJob still Doc |
| 2026-08-17 | Topology waves 0–5: CP-BIND/CFG/TENANT → API (kit boot, Sync runtime-config industry+finance, SHARED-ready schema + kit filter); CP-PLACE/TOPO vocabulary still Doc; SHARED pool not sellable |
| 2026-08-17 | CP-TOPO/BIND/CFG/PLACE/TENANT: deployment topology declared; SHARED pool and placement not built |
| 2026-06-15 | Initial honest matrix; clinic CLI-* green target; cross-app highlights |
| 2026-06-16 | CLI-PRESET-* product lines per clinic ADR |
| 2026-06-15 | DH-FX / FC-FX / BK-FX / LG-FX coverage rows (CBAR ecosystem refactor) |
| 2026-06-15 | Re-audit pass 2: HT-FX/WS-FX/WS-CAL/CN/AS/CRM-CAL/LG-CAL SHIPPED; IND-VOEN; BANK-MDM UI |
| 2026-07-02 | CRM v3.0 SHIPPED: CRM-PARTY-*, CRM-IMPORT-*, CRM-CONV-01; CRM-VOEN-01 persist |
| 2026-07-14 | CLI-25 patient card: now/next + pending labs + results/plan previews (card-summary/feed) |
| 2026-07-18 | CLI-30 multi-resource: Pattern A sanatorium allocations+skills; Pattern B Appt.resourceId |
| 2026-07-19 | CLI-06/28 Ops wave: paginated `/patients` + anamnesis gate; `/inpatient/census`; Tenant working hours + matrix horizon/patient filters |
| 2026-07-19 | CLI-26: atomic check-in → CHECKED_IN; auto-complete by endsAt; NO_SHOW burns quota; MANUAL channel; nurse agenda+kanban |
| 2026-07-19 | CLI-26: Location board UX (`ResourceDayMatrix`) + nurse `mine=1` STAFF filter |
| 2026-07-18 | CLI-26: (superseded) nurse check-in auto-completes short procedures |
| 2026-07-14 | CLI-26 procedure day-ops: CHECKED_IN/NO_SHOW, reception matrix DnD, nurse QR anti-fraud |
| 2026-07-14 | CLI-27 clinic→hotel capacity foresight (remaining% warn/critical + CAPACITY_CHANGED) |
| 2026-07-14 | CLI-28 patient clinical demographics (sex, DOB→age, blood, emergency contact) |
| 2026-07-18 | CLI-29 ops home day dashboard (`/` + `/api/ops/day-summary`) |
| 2026-07-21 | CLI-31 doctor-confirm FIFO planning (PROPOSED → placeConfirmedProcedures; rotation/substitution; peak; labs) |
| 2026-07-21 | CLI-32 diagnostic catalog DB + LabOrderItem/LabResult; admin CRUD; lab list table/filters |
| 2026-07-22 | CLI-33 cashier ops: queue/shifts/unified bill/multi-channel settle/over-quota |
| 2026-07-22 | CLI-34 print forms (lab/USM/checkup/procedures) + branding |
| 2026-07-22 | CLI-05: `/appointments` practitioner day matrix; remove nav `/scheduling` |
| 2026-07-22 | Remove dead legacy scheduling: `/scheduling` page, `GET /api/scheduling/slots`, `getAvailableSlots`; home quick-link cleaned |
| 2026-07-22 | CLI-35 sidebar cleanup: Setup→Catalogs/Rules; wards under Inpatient; `/executive` merged into Home (owners); `/admin/catalog-favorites` merged into diagnostic-catalog favorites tab; both routes removed |
| 2026-07-22 | CLI-36 practitioner shift rotation: rule engine (weekly/parity/cycle) + exceptions; matrix off-shift block; booking guard; Shifts admin modal |
| 2026-07-22 | CLI-37 UI list/filter standard: EraListFilterBar instant+inline Reset; clinic home shared date; name-first + icon actions |
| 2026-08-27 | HOT-06: outbox + clinic `/reception/extra-tickets` Issue ticket + 3-copy print + nurse gate. Write drain live on sanatorium desk. Still HEADLESS (not SHIPPED). |
| 2026-08-27 | SaaS Wave 1: hotel request tenant (JWT/session/`enterSatelliteTenant`); Super-Admin Elektraweb + clinic cutover policy + Sync row upsert; widget org login; property env stripped. HOT-06 still HEADLESS (SuperAdmin SCREEN). |
| 2026-08-27 | SaaS Wave 2: clinic request tenant (login/SSO/JWT/middleware ALS; lifecycle S2S; ops stamps via `requestOrganizationId`). AC-CLI-TENANT still 🟡. |
| 2026-08-27 | SaaS Wave 3: F&B/retail/CRM/wholesale/logistics/construction/auto request tenant; finance Nest ALS audited (no kit port). HOT-06 still HEADLESS; TENANT ACs still 🟡. |
| 2026-08-27 | SaaS Wave 4: multi-org cron (`runCronForEachTenant` leftovers + `byOrganization`); SHARED list = `ERA_CRON_ORGANIZATION_IDS`. HOT-06 still HEADLESS; TENANT ACs still 🟡. |
| 2026-08-28 | SaaS Wave 5: hotel+clinic lab two-org isolation CI + UAT lab/field split; signoff lab passed. Field UAT open; TENANT ACs still 🟡; no SHIPPED/`ga`. |
| 2026-08-28 | SaaS Wave 6: HOT-06 lab SHOW path (SuperAdmin policy + clinic Issue-ticket); extension SPA Insert still HEADLESS; not SHIPPED/`ga`. |
| 2026-08-28 | SaaS Wave 7: Placement lab hop SHARED→DEDICATED advance chain; slice stub; AC-CP-TOPO still 🟡; no live migrate sell. |
| 2026-08-28 | SaaS Wave 8: EW ingest ALS stamps (`bridgeRequestOrganizationId`); HOT-06 still HEADLESS / not SHIPPED. |
| 2026-08-28 | SaaS Wave 9: live pool smoke scripts (`ERA_WAVE9_POOL_SMOKE`) hotel+clinic + HOT-06 field runbook; TENANT still 🟡; HOT-06 not SHIPPED; no `ga`. |
| 2026-08-28 | SaaS Wave 10: cron org DB-discover (`listOrganizationIds` / User DISTINCT); env override wins; TENANT still 🟡; no `ga`. |
| 2026-08-28 | SaaS Wave 11: hotel curated JSON placement slice + orch sliceMeta; AC-CP-TOPO still 🟡; host apply open; no `ga`. |
| 2026-08-28 | SaaS Wave 12: honesty closeout — status drift fix + `check:acceptance` SaaS bans; TENANT/TOPO 🟡; HOT-06 HEADLESS; no `ga`. |
| 2026-08-23 | Hotel guest tours HOT-TOUR-01 SHIPPED: `/tours` roster + TOUR folio + `/fleet` + print; SKU hotel_transfers; AC-HOT-TOUR Scaffold ✅; UI SCREEN (not SHOW) |
| 2026-08-30 | Nafta card wave (3): (1) CLI-32/34 intake checklist `PKG-NAFTA-INTAKE` + live instantiate; (2) CLI-49 Solyuks/`belinə`/`NAFTALAN_FILL`/empty-catalog UX + always rematch on `#23`; (3) CLI-25/48 Baku `parseBakuDateTime` + now/PLAN `gte now`. Ops: seed catalogs then re-Apply `#23` (+ `#31` if USG). Not Pilot-ready / not GA. |
| 2026-08-31 | CLI-55 PLANNED: episode as care course (ADR clinic-episode-as-clinical-course). Card switcher, episode children, walk-in close. Not started; waves TBD. CLI-06 anamnesis-on-demographics superseded when CLI-55 ships. |
| 2026-08-31 | CLI-55 **SCREEN**: episode as care course waves W1–W4 (schema/stamp, gates, card switcher, walk-in close+cron). Not SHIPPED / not Pilot. |
| 2026-08-31 | Nafta cutover: hotel `#15` Agency Statement → AGENCY folio (not 1C); `#14` extra bed 96/48; F&B `#30`–`#32` + Retail `#33` wizards API (not SHIPPED) |
| 2026-08-30 | Clinic catalog seed layers: satellite **base** + Nafta **org overlay** (ADR clinic-catalog-base-and-org-overlay-seeds). Wrappers `db:seed:physio` / `db:seed:diagnostic-catalog` run both. |
| 2026-08-19 | HOT-RPT-01/02 Hotel Management Reports W1–W3 (P0 ZIP + P1 catalog + cubes/3-year + email ZIP link HEADLESS); STUB → API — not SHIPPED (no UAT evidence) |
| 2026-08-20 | HOT-AGP-01/02/03 Agency portal P0–P1 (CP grants + hotel book + FO inbox + passport scan); Status=API; AC-HOT-AGP 🟡; SKU `hotel_agency_portal` |
| 2026-12-02 | CLI-38 SHIPPED deepen: SA course procedure feed (`GET …/episodes/:id/procedure-journal`); Course history tab **Procedures** → Trace drill-down; SuperAdmin **Y**; not Pilot / sell unchanged |
| 2026-12-01 | CLI-38 SHIPPED deepen: SA procedure journal (`GET /api/procedures/:id/trace`); History on matrix card + guest Plan + nurse info; home-pair-first Approve; Layer B `roster_reseat` (actor on Approve and Saxla); SuperAdmin actor **Y**; not Pilot / sell unchanged |
| 2026-12-01 | CLI-38 SHIPPED deepen: Approve/Save in-pass cabin+staff simulation; miss summary toast+audit; dual-post/mixed-home warnings; override inherit home in lists; matrix staff-missing hint + check-in confirm; ADR/PRD/module-map; not Pilot / sell unchanged |
| 2026-11-30 | CLI-38 SHIPPED deepen: optional duty-line home cabin (`homeResourceId`); Saxla seats person+cabin; Approve/Təsdiqlə reseats future STAFF+LOCATION when free; dual-view chips; second-pass LOCATION-only pool + slot-scan pair tests; actors unchanged; not Pilot / sell unchanged |
| 2026-08-17 | CLI-38 staff kind + monthly nurse/lab duty roster (`/sanatorium/nurse-roster`); clinic-local absences; planner honors approved posting |
| 2026-08-03 | Hotel FO money / City Ledger audit: HOT-CASH/CO/CL/NA/XFER/BEO/AG/UI rows + ADR hotel-city-ledger-and-fo-money; P5 backlog H-BL-40…48 |
| 2026-08-03 | P5 ship: HOT-CO-02/CASH-03..05/CL-05/NA-02/AG-02/UI-01 → SHIPPED; Finance allocate UI + paymentTermsDays |
| 2026-08-04 | Hotel acceptance closeout: IM/PRM/Sprint/edition synced; Product Readiness remains mvp/🟡 (Scaffold/UI/Pilot open) |
| 2026-08-04 | Hotel BE scaffold green: negative-path suites; DEPOSIT over-HELD refuse; HOT-02 scoped out of AC-HOT-RATE; INT excl. from BE rollup |
| 2026-08-05 | Bank Product Factory: typed paramsJson + activate/retire + apply-on-originate (deposit/loan/card/current); ops UI authoring; readiness stays 🟡/mvp |
| 2026-08-06 | Bank Capability Inventory SSOT (IN/PARTIAL/DECLARED/OUT); Acceptance/PRD/editions disclose mid-size AZ CBS ≠ full ABS; YC yellow-clear lab-pilot |
| 2026-09-01 | List workspace: kit `EraListWorkspace` + server COUNT/page; clinic patients/lab-orders/sanatorium + hotel guests/FO reservations (CLI-37 / HOT-UI-01) |
| 2026-09-01 | List polish: `usePaginatedList` on 5 screens; FO row tint + guestId→ALL; hasNotes btrim; dateFrom/To UI; `paginationMode=server` |
| 2026-11-09 | HOT-MRZ-01 crop selection fix (pointer window-draw + min box + imageReady + blob revoke; crop-rect tests); Status stays API; AC-HOT-MRZ 🟡; Sell/edition unchanged |
| 2026-11-10 | HOT-MRZ-01 PDF first-page + skew crop angle (−45…+45); Docker worker copy + file-type/onError harden; Status stays API; AC-HOT-MRZ 🟡; Sell/edition unchanged |
| 2026-11-27 | CP-SITE-01/02 public marketing site catalog + demo→CRM (API); AC-CP-SITE 🟡 out of BE rollup; UI SCREEN; not SHIPPED / sell unchanged |
| 2026-11-27 | CP-SITE tails A→F: Site catalog admin pick-from-system, unified SiteHeader/mobile, EN, SEO, polish; still API/SCREEN, not SHIPPED / sell unchanged |
| 2026-11-27 | CP-SITE second-pass: admin tagline/body/image + unprefixed `/calc` + apex `/` locale split; statuses unchanged (API/SCREEN, not SHIPPED) |
| 2026-11-27 | CP-SITE ship PR #484 → `dev` + staging smoke; CP-SITE-01/02 stay **API** / SCREEN; AC-CP-SITE 🟡; sell/`ga` unchanged |
| 2026-11-27 | CP-SITE redesign wave (local, pre-ship): SiteHeader hover mega-menu + IA; `satellite_links` edges in catalog; ArchitectureMap on home/industry/product; footer contacts from `site.*`. CP-SITE-01/02 stay **API** / SCREEN; AC-CP-SITE 🟡 out of BE rollup; no SHIPPED / sell/`ga` unchanged |
| 2026-11-27 | CP-SITE redesign close gaps (local): SuperAdmin Edges tab; ArchitectureMap banking_dbo; public copy purge (products / Auto Service / CRM). CP-SITE-01/02 stay **API** / SCREEN; AC-CP-SITE 🟡; no SHIPPED / sell/`ga` unchanged |
| 2026-11-29 | CP-SITE v3.1 local (prompt+mocks): home/product/calc wizard, menu E2, locale legal/partners, site_industry_presets. Status **API**/SCREEN; AC-CP-SITE 🟡; no SHIPPED / sell/`ga` unchanged |
| 2026-11-29 | CP-SITE v3.1 second-pass: footer `/partners` + bare-public privacy/status/partners; catalog `industryPresets` normalize; calc marketing CTAs → `/calculator` pick; seed presets in `seedSiteCatalog`; wizard industry switch. Status **API**/SCREEN; AC 🟡; sell/`ga` unchanged |
| 2026-12-02 | CP-SITE v4.1 local: site_content_v4 + taxonomy 7×20×37 + content seed draft + product/industry templates + calc K3/K10 + brand/SEO/llms; Status **API**/SCREEN; AC-CP-SITE 🟡; sell/`ga` unchanged; UAT-SITE-V4 open |
| 2026-12-03 | CP-SITE v4.1 second-pass: `/calc` marketing links → locale calculator; industry SEO + gate-0; admin contentStatus i18n; pricing/landing XOR copy humanized. Status **API**/SCREEN; AC 🟡; sell/`ga` unchanged |
| 2026-12-14 | CP-SITE-01 public catalog/page-meta are DB reads; `seedSiteContentV4` moved to API startup + `POST /v1/admin/site-catalog/sync-content`; `@era365/database` `index.cjs` exports the site seeds (image no longer overwrites the entry). Status stays **API**/SCREEN; AC-CP-SITE 🟡; not SHIPPED; sell/`ga` unchanged |
| 2026-12-21 | CP-SITE-03 programmatic SEO engine: `site_pseo_pages`, public PUBLISHED reads, Super Admin `/pseo`, wave-1 ~276 pages. After merge with Stage 1, sitemap and `/{locale}` llms list catalog 13×20 and published pSEO slugs. Status **API**/SCREEN; AC-CP-SITE 🟡; not SHIPPED; sell/`ga` unchanged |
| 2026-12-02 | Clinic reports R0–R6: shared report chrome; /reports/procedures-by-doctor + /reports/diagnoses-by-doctor (old screens kept); hotel-truth country nights; revenue name labels + footer total; assignment ledger columns; bonus UX; insurance OUTPATIENT honesty. Status stays SCREEN (CLI-42 pivot deepen / CLI-53/56/63/64/INS); no Demo/Pilot/clinic.yaml lift. |
| 2026-12-02 | Clinic reports R0–R6 second-pass: revenue `name`/`label` on `GET /api/reports/revenue` (not admin picker); diagnoses-by-doctor DOCTOR self-scope; `/api/reports/procedures/doctors` accepts diagnoses API too. SCREEN deepen only; Gate/Pilot/`clinic.yaml` untouched. |
| 2026-12-29 | FNB table create fix: `/floor/hall` + `/admin/tables` + Elektra autonumber when code empty; bulk skip numeric-equivalent codes; `TABLE_DUPLICATE` scoped to `PosTable` P2002; grid bbox layout; FNB-03 note only; Gate/Pilot unchanged. |
