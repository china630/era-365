| Date | Change |
|------|--------|
| 2026-12-30 | Orchestrator PR #271 HEAD `f803dac4e`: `@Public()` on `v1/internal/workforce/fnb/*` + `v1/internal/structure/*` (sync-fnb deploy + F&B/retail upsert); boot check listen + `/health`. No UI. CP-STRUCTURE-01 / FNB-WEB-PR1A stay **SCREEN** / 🟡; no Scaffold ✅; UAT open — not SHOW. Gate/Pilot/edition yaml unchanged. |
| 2026-12-30 | Orchestrator boot fix (PR #258 `StructureModule` cycle): no UI — `forwardRef` on Structure ↔ WorkforceHub; CI `check:api-app-module-graph` after production API build. FNB-WEB-PR1A multi-outlet APIs unchanged. CP-STRUCTURE-01 / FNB-WEB-PR1A stay **SCREEN** / 🟡; no Scaffold ✅; UAT open — not SHOW. Gate/Pilot/edition/`fnb.yaml` unchanged. |
| 2026-12-30 | PR #256 merge `master` #258 (`42d69643e`): no new screens — PR3 fire/waiter/print routes gain PIN outlet guards; RBAC catalog v10. FNB-WEB-PR3 + FNB-WEB-PR1A stay **SCREEN** / 🟡; no Scaffold ✅; UAT open — not SHOW. Gate/Pilot/edition/`fnb.yaml` unchanged. |
| 2026-12-30 | FNB-WEB-PR1A r7 acceptance: no new screens — roster POST pre-write outlet guard + CP rollback + backfill `cp_revision` + pending actor (API only). Stays **SCREEN** / 🟡; no Scaffold ✅; UAT open — not SHOW. Gate/Pilot/edition/`fnb.yaml` unchanged. |
| 2026-12-30 | FNB-WEB-PR1A r6 acceptance: no new screens — roster orch AuthZ/revision + §27.5 route inventory + reports JWT fallback (API only). Stays **SCREEN** / 🟡; no Scaffold ✅; UAT open — not SHOW. Gate/Pilot/edition/`fnb.yaml` unchanged. |
| 2026-12-30 | FNB-WEB-PR1A r5: no new screens — PIN §27.5 query-outlet guard + orch roster pending sync (API/AuthZ). Stays **SCREEN** / 🟡; no Scaffold ✅; UAT open — not SHOW. Gate/Pilot/edition/`fnb.yaml` unchanged. |
| 2026-12-30 | FNB-WEB-PR1A r4: `/admin/roster` **staff-by-outlet** tab (list, add staff, bulk assign/revoke + confirm modal); outlets modal open-check confirm. Stays **SCREEN** / 🟡; no Scaffold ✅; UAT open — not SHOW. Gate/Pilot/edition/`fnb.yaml` unchanged. |
| 2026-12-30 | FNB-WEB-PR1A r2: roster outlets modal (Cancel, primary, search, sync retry), PIN switch progress + non-current target, `/select-outlet` hides open sum when omitted. Stays **SCREEN** / 🟡; no Scaffold ✅; UAT open — not SHOW. Gate/Pilot/edition/`fnb.yaml` unchanged. |
| 2026-12-30 | FNB-WEB-PR1A r1: initial multi-outlet PIN/switch/roster/orch panel deepen (superseded in IM by r2 proof). |
| 2026-12-28 | Hotel HOT-FO-04 stay-slice coalesce + room-plan overdue (no new screen). **SCREEN**; AC-HOT-AMEND stays 🟡; COVERAGE API; FO SHOW rollup unchanged. Gate/Pilot/edition/`hotel.yaml` untouched. |
| 2026-11-20 | Clinic CLI-57/58 pin jump abort: day-invariant pin miss + pin cabin jump; Saxla draft retain on network fail + `same_day` toast (extras catch too). Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs image. |
| 2026-11-20 | Clinic CLI-58 stable rhythm: rhythm beats qty/stay end; recalc + `SERIES_RHYTHM` on illegal day move (i18n); unit matrix; UAT §2a. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs image. |
| 2026-11-20 | Clinic CLI-12/25 own-blank: intake set/edit/clear modals (date on row); restore on clear when no other order; create blocked while blank. Stays SHIPPED deepen; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. Needs image. |
| 2026-11-19 | Clinic CLI-58 hard-series append streak: same-SKU kept + illegal filter (unit Irina-class); droplet repair. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. |
| 2026-11-19 | Clinic CLI-58 second-pass: Day series clinic defaults UI; sibling seat/recalc policy. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. |
| 2026-11-18 | Clinic CLI-58/57: Day series SatAdmin modal (multi+chips, mode/cap); Settings Baths chip removed; joint Saxla + fact-replan. Stays **SCREEN**; AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. |
| 2026-12-13 | HOT-BOOK-01 group ops: bulk dates include in-house rooms by default; cancel leaves them unchecked and disabled. Name-only save does not clear company, booker, or agency. OpsUI only. SatAdmin / OrgOwner / SuperAdmin unchanged. Stays **SHOW** / SHIPPED. No new screen. Gate/Pilot/edition unchanged. |
| 2026-12-12 | HOT-BOOK-01 group booker quick-create: add a missing contact guest from the group form and allotment pickup. OpsUI only. SatAdmin / OrgOwner / SuperAdmin unchanged. Stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-11-03 | HOT-BOOK-01/02 corp+medical second-pass: GroupBooking keep FO medical; package-switch clear; medical rate≠contract toast off. Stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-11-03 | HOT-UI-01 FO lists: party channel agency+company; company in `q`; in-house Res.ID copy. Stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-11-02 | HOT-BOOK-02 / HOT-CL-01 card UI: `FieldGroupBox`, Travel agent / Company, payer/Gross-Net chips, Müqavilə when AGENCY/COMPANY; `+`/plane `h-9` flush with inputs. Stays **SHOW** / SHIPPED. Kit 1px density + group-box (CLI-37). Gate/Pilot/edition unchanged. |
| 2026-11-02 | Kit `CatalogField` combobox dismiss (CLI-37): outside pointer/focus / Escape / clear closes portaled list. Cross-satellite SHOW/SHIPPED screens unchanged; Gate/Pilot/edition unchanged. |
| 2026-11-02 | HOT-UI-01 FO list polish: `/fo/reservations` children + departed strike + Res.ID copy; `/fo/in-house` live party. Stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-11-01 | HOT-CASH-01 paymentCategory pay + mid-stay Return category credit (folio + FO header). Cash/CL stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-11-01 | Clinic CLI-64 patient assignment ledger `/reports/patient-assignments` **SCREEN** (print included). Not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-01 | Clinic CLI-64 second-pass: print RBAC mapped; room filter options stable; empty visit lines ≠ inPackage. Stays **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-01 | Clinic diagnostics↔package UX parity closeout: assignedStudies lock; modal accordion + Ödəniləcək; Paket/Diaqnostika red→blue scales. Stays **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-01 | Clinic diagnostics second-pass closeout: studyBalances burns + Diaqnostika studyQuota merge + partial-save guard. Stays **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-02 | Clinic `/sanatorium` 1-click select / 2-click open Guest (CLI-13/37 SHIPPED deepen; CLI-54 still **SCREEN**). Gate/Pilot/edition unchanged. |
| 2026-11-02 | Clinic `/sanatorium` select/double-click second-pass closeout: UAT + DELIVERY synced; selected ring+bg. Stays SHIPPED deepen / CLI-54 **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-01 | Clinic diagnostics Extra tickets second-pass: kind badge + cancel copy; lab/visit search by title; MIXED_PATIENT across kinds; board UI text no longer claims card Pay. Stays **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-01 | Clinic paid diagnostics UX: package amountNet 0 + heal; Diagnostics modal master–detail no Pay; Extra tickets pay desk for labs/visits. Stays **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-02 | Clinic CLI-62/57 deepen: OPEN unseated day-anchor out of FIXED restGap; bath Saxla afternoon/next-day retry; package_assign audit startOn. CLI-57/62 stay **SCREEN**; AC-CLI-OPEN-ATTEND / AC-CLI-ASSIGN 🟡; not SHOW. Gate/Pilot/edition/`clinic.yaml` untouched. |
| 2026-11-02 | Clinic CLI-62/58 second-pass: OPEN day-anchor also out of overlap/compat rules; bath next-day also afternoon retry. Still **SCREEN**; Gate/Pilot/edition untouched. |
| 2026-11-02 | Clinic CLI-12/57: auto LAB analyses+diagnostics package stamp + studyBalances heal on assign GET (+ day-1 linkExisting; remaining quota). Diagnostics modal still **SCREEN**; not SHOW. Gate/Pilot/edition untouched. |
| 2026-11-01 | Clinic paid diagnostics from episode: Diagnostics tab prescribe+Pay; over-quota lab/visit is `LabOrder`/`Visit` (not procedure cheque). **Second-pass:** pay-gate on GET/publish/complete/blank/print; package unpaid list merges diagnostics. **UX polish + card UX:** kit `Field` time; editable visit draft; catalog kind label; card Pay/delete on unpaid. **Visit pay-gate:** complete/CPOE/diagnosis/Rx refuse unpaid (`VISIT_AWAITING_PAYMENT`). CLI-12 paid UI + CLI-57 stay **SCREEN**; not SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-31 | Clinic list nationality code, first doctor, hotel checkout (CLI-54 still **SCREEN**). Paid lab over quota is a cheque row only with a catalog price; in-quota lab stays a lab order (CLI-57 still **SCREEN**). Gate/Pilot/edition unchanged. |
| 2026-10-31 | Clinic CLI-57 massage line can name one masseur — still **SCREEN**; not SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-30 | Clinic #378/#379: package-assign save-ask (blue/gray) + extra-tickets room/name + today-forward + print/card `дд.мм.гггг` — CLI-57 still **SCREEN**; not SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-30 | Clinic second-pass closeout: Pay keeps OPEN day-bucket; arrival sort; home range i18n — CLI-57/62 still **SCREEN**; not SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-30 | Clinic package/OPEN/home/reports deepen: CLI-57/62 stay **SCREEN** (Saxla redispatch + OPEN extras day-bucket + modal №); `/sanatorium` arrival + home range + diagnoses Fəsil CatalogField under SHIPPED/SCREEN deepen — not SHOW. Gate/Pilot/edition unchanged. |
| 2026-10-29 | CLI-26 deepen closeout: `/sanatorium/resources` modal Check-in + nurse unpaid→Late; still under SHIPPED day-ops (not a new SHOW claim). Gate/Pilot/edition unchanged. |
| 2026-10-29 | CLI-62 closeout second-pass: still **SCREEN** (DnD/plan/SAME_DAY cabin refuses documented); UAT §11b open → not SHOW; Gate/Pilot/edition unchanged. |
| 2026-10-28 | CLI-62 open attendance + SAME_DAY + foresight **SCREEN**; UAT §11b open → not SHOW; AC-CLI-OPEN-ATTEND 🟡. Gate/Pilot/edition unchanged. |
| 2026-10-28 | CLI-61 / HOT-CASH-02 / HOT-NA-01: pending `revenueCode` Zod+heal; NA blank-pending fail (no `UNKNOWN`). CLI-61 **SCREEN**; HOT-CASH-02/NA SHIPPED deepen. Gate/Pilot/edition unchanged. |
| 2026-10-28 | CLI-61 / HOT-CASH-02: clinic walk-in+extras pending stamp `revenueCode`; hub refuses blank. CLI-61 stays **SCREEN**; HOT-CASH-02 SHIPPED deepen. Gate/Pilot/edition unchanged. |
| 2026-10-28 | HOT-NA-01/02 stop-step reservation refs + Open card on `/night-audit`. Stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-10-28 | HOT-CASH-02 pending receipt modal + shared `ensureOpenCashShift` (folio/pending). Cash/CL stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-10-28 | HK kit table/card shell tokens (`DATA_TABLE_SHELL` / `CARD_CONTAINER`) on secondary HK screens (+ consumption). HOT-HK-01…04/06 stay **SCREEN**/API. Not SHOW / not SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-10-27 | HK playbook/i18n: filter+grid+modal across discrepancy/closed/forecast/roster/rotation/minibar/consumption/stock; laundry money coerce. HOT-HK-01…06 stay **SCREEN**/API. Not SHOW / not SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-10-27 | HK second-pass: void IN_PLANT on laundry grids; express % on amount; stay linen edit-only. HOT-HK-03/05 stay **SCREEN**. Not SHOW / not SHIPPED. |
| 2026-10-27 | HK audit wave: soft sort+room#, checkout laundry void+retry, FO amount, stay linen, maids edit/unlink, discrepancy create. HOT-HK-* stay **SCREEN**. Not SHOW / not SHIPPED. |
| 2026-10-27 | HK sheet/rooms polish + laundry intake preview + checkout `LAUNDRY_OPEN` keeps dialog. HOT-HK-03 stays **SCREEN**. Not SHOW / not SHIPPED. |
| 2026-10-27 | HK sidebar groups (staff / minibar / guest services), secondary HK empty-state chrome, maids picker org-unit + position. HOT-HK-* stay **SCREEN**. Not SHOW / not SHIPPED. |
| 2026-10-27 | HOT-HK-03 stays **SCREEN**. Archive dates are read-only; PDF is the open date and floor. Not SHOW / not SHIPPED. Hotel SHOW rollup unchanged. |
| 2026-10-27 | HOT-FO-04 stays **SCREEN**. Card save, Elektra, and an OTA modify move the slice plan from the first open night. No new screen. AC-HOT-AMEND stays 🟡. Hotel SHOW rollup unchanged. |
| 2026-10-27 | HOT-AG-01 second-pass terminal allotments read-only — stays **SHOW** / SHIPPED. Gate/Pilot/edition unchanged. |
| 2026-10-27 | HOT-AG-01 contracts UI honesty (icon actions, explicit party type, Cancel/Expire) — stays **SHOW** / SHIPPED. Open debts SC-REST/DEP/REL. Hotel SHOW rollup / Gate / Pilot / edition unchanged. |
| 2026-10-29 | HOT-CASH-01 folio polish shipped #368/#369 + staging Otaq/Tibbi paket + PKG desc cleanup — Cash/CL stays **SHOW**; HOT-FOLIO-DESK API/SCREEN until UAT. Gate / Pilot / edition unchanged. |
| 2026-10-29 | HOT-CASH-01 folio polish second-pass (Bu sətri ödə GUEST-only; PKG Təsvir i18n) — Cash/CL stays **SHOW**; HOT-FOLIO-DESK API/SCREEN until UAT. Gate / Pilot / edition unchanged. |
| 2026-10-29 | HOT-CASH-01 folio UI polish (drop Sətir; Debit\|Credit wash; Bu sətri ödə; EraMenu portal; short labels) — Cash/CL stays **SHOW**; HOT-FOLIO-DESK API/SCREEN until UAT. Gate / Pilot / edition unchanged. |
| 2026-10-29 | HOT-REV-01 SatAdmin master-data `allowManualCharge`/`allowManualPayment` toggles (second-pass); HOT-CASH-01 Extra charge/pay flag gates — Cash/CL **SHOW**; HOT-FOLIO-DESK / HOT-REV-01 API/SCREEN. Gate / Pilot / edition unchanged. |
| 2026-10-29 | HOT-CASH-01 Debit\|Credit ledger + stay-wide lodging Accept payment; HOT-REV-01 Nafta v2 catalog/remap scripts — Cash/CL stays **SHOW**; HOT-FOLIO-DESK / HOT-REV-01 remain API/SCREEN until UAT. Gate / Pilot / edition unchanged. |
| 2026-10-27 | HOT-CASH-01/04 ledger signs + open-debt payment gate (card folio) — Cash/CL stays **SHOW**; HOT-FOLIO-DESK remains API/SCREEN until UAT. Gate / Pilot / edition unchanged. |
| 2026-10-27 | HOT-CL-01 room payer / gross-net **SHOW** (card strip); HOT-AG-01 contracts at `/distribution/contracts` **SHOW**. Hotel SHOW rollup / Gate / Pilot / edition unchanged. |
| 2026-11-01 | CP-SA-CONSOLE-01 vendor console `platform.era-365.online` **SCREEN** (parallel to `app` `/super-admin/*`); dual shell until cutover. Not SHOW / not SHIPPED. Platform PRM UI/Demo/Pilot/edition unchanged. |
| 2026-11-05 | CP-STRUCTURE-01 / CP-HOME-01 owner hierarchical Structure UX + Home summary + second-pass (token/label/create) — stay **SCREEN** / not SHOW. Lab signoff + UAT-SMOKE UI rows. Platform PRM sell unchanged (`mvp`). |
| 2026-11-03 | Control Home wave + acceptance closeout: Structure + home org + 7d grace + billing line dims + app `/super-admin` → platform redirect; Comms Hub stub; second-pass launch suspend + late-month workforce enable. CP-HOME/STRUCTURE API/SCREEN; CP-COMMS NONE stub. Not SHOW / not SHIPPED. Platform PRM unchanged (`mvp`). |
| 2026-11-05 | CP-CHANNELS spine: links on retail/finance/ops sats + guest/revenue gates. Still **SCREEN** / not SHOW. PRM sell unchanged. |
| 2026-11-05 | CP-CHANNELS second-pass: sibling money gates + connect sync + edition AUTH_ONLY. Still **SCREEN** / not SHOW. |
| 2026-11-03 | CP-CHANNELS-01 **SCREEN** (SA Channels + hotel/clinic `/admin/links` + bridge gates; F&B ops hide on channel off). Invoice tree SCREEN deepen. Not SHOW. PRM sell unchanged. |
| 2026-11-03 | CP-CHANNELS polish: `ChannelEdgeCard` + F&B `/admin/links`; Sprint deferred `S-CHANNELS-*` / `S-COMMS-HUB`. Still **SCREEN** / not SHOW. |
| 2026-11-05 | CP-CHANNELS harden SCREEN deepen; CP-COMMS-01 → SCREEN shell (list+compose local drafts). Not SHOW. |
| 2026-11-06 | CP-CHANNELS card UX (kind/flow + peer groups); CP-COMMS-01 → SCREEN server inbox + recipients. Not SHOW / not SHIPPED. |
| 2026-11-06 | CLI-32 diagnostic-catalog: create defaults Modality by Növ; edit save keeps Modality (`formRef` on service/modality/category/analyte); droplet `LAB-GLU`→LAB. SHIPPED deepen. Gate/Pilot/edition unchanged. |
| 2026-11-07 | CLI-51 per-block modes + fractional/weekly quotas (still **SCREEN** / not SHOW). AC-CLI-SAN-QUOTA 🟡. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-51 DAILY_RATE wizard + SatAdmin deepen (still **SCREEN** / not SHOW). AC-CLI-SAN-QUOTA 🟡. Gate/Pilot/edition unchanged. |
| 2026-11-07 | CLI-62 matrix queue label larger; full counts on the first cabin only. Still **SCREEN** / not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-62/34 second-pass: OPEN-first on episode summary + card `mergeDays`; ADR print forms synced. CLI-62 **SCREEN**; CLI-34 SHIPPED deepen. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-34 lab blank omits empty/dash/echo rows + renumbers. SHIPPED deepen. Gate/Pilot/edition unchanged. |
| 2026-11-13 | Nurse tablet: guest name last line, header battery, kiosk PIN via `EXPO_PUBLIC_KIOSK_PIN_HASH` (no plaintext in repo), OTA `versionCode` 4. Still not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-13 | Nurse tablet kiosk harden (HyperOS caption hide, lock-task chrome) + OTA `versionCode` 3 on `tablet-apps/nurse`. Still not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-12 | Nurse tablet update files are served from the orchestrator. Not a new SHOW class. Gate/Pilot/edition unchanged. |
| 2026-11-11 | Nurse tablet `apps/clinic-nurse-app` is the same CLI-26 board on Android. Not a new SHOW class until a device UAT. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-62 OPEN-first day sort (plan/print/nurse). Still **SCREEN** / not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-57 failed Saxla: plan no longer lists unseated package drafts. Still **SCREEN** / not SHOW. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-57 day-1 package night / template-missing error toasts. Still **SCREEN** / not SHOW. Hotel FO nights debt open. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CLI-57 extra-tickets: only `OPEN` episodes (checked-out hidden every scope). Extra tickets stay **SHOW**; CLI-57 **SCREEN**. Gate/Pilot/edition unchanged. |
| 2026-11-06 | CP-CHANNELS thin-spot: hotel OpsShell links + legacy i18n. Still **SCREEN** / not SHOW. PRM sell unchanged. |
| 2026-11-06 | CP-CHANNELS second-pass money preflights (retail/clinic siblings). Still **SCREEN** / not SHOW. PRM sell unchanged. |
| 2026-11-06 | Sat peer-links parity: mesh links + retail POS edition UI + Comms IN_APP user-scope. CP-CHANNELS/CP-COMMS stay **SCREEN** / not SHOW. PRM sell unchanged. |
| 2026-11-03 | CP-CHANNELS second-pass i18n on ChannelEdgeCard + invoice sat labels. Still **SCREEN** / not SHOW. |
| 2026-10-26 | HOT-FO-04 stays **SCREEN**. Saving dates clamps the room-plan bar to the header checkout. No new screen. AC-HOT-AMEND stays 🟡. Hotel SHOW rollup unchanged. |
| 2026-10-26 | HOT-HK-03 floor sheet + `/hk/rooms` **SCREEN** (shared cleanliness pill). UAT §34 open. Not SHOW / not SHIPPED. Hotel SHOW rollup unchanged. |
| 2026-10-25 | HOT-FO-04 stay amendment **SCREEN** (card, chessboard, room plan). In-house door clash is today (Asia/Baku) through checkout. HOT-FO-03 suggestions use that window. Both stay API. AC-HOT-AMEND stays 🟡. Gate, Pilot, and edition unchanged. |
| 2026-10-30 | CP-WF-JOB-01 job architecture **SCREEN** (`/job-architecture`, `/org-chart` + positions/employments/hr-settings/org-structure deepen); COVERAGE Status=API; AC-CP-WF-JOB 🟡 out of BE rollup. Not SHOW / not SHIPPED. Gate / Pilot / edition unchanged. |
| 2026-09-30 | CP-WF-FIT-01 fitness files **SCREEN** (employments + floor); COVERAGE Status=API. Not SHOW / not SHIPPED. |
| 2026-09-30 | CP-WF-SELF-01 employee cabinet **SCREEN** (`/workspace/me` + requests); COVERAGE Status=API. Not SHOW / not SHIPPED. |
| 2026-09-30 | FIN-HR-MIN-01 CP minutes → payroll premiums **SCREEN** (existing `/payroll` slip); COVERAGE Status=API. Not SHOW / not SHIPPED. |
| 2026-09-30 | CP-WF-MIN-01 minute buckets **SCREEN** (read-only timesheet line); COVERAGE Status=API. Not SHOW / not SHIPPED. |
| 2026-09-30 | CP-WF-FLOOR-01 live floor **SCREEN** (`/workspace/workforce/floor`); COVERAGE Status=API. Not SHOW / not SHIPPED. |
| 2026-09-24 | CP-WF-MIG-01 migration wizard **SCREEN** (`/workspace/workforce/migration`); COVERAGE Status=API. Class stays **SCREEN** (not SHOW / not SHIPPED). |
| 2026-09-24 | CP-WF-ROSTER-01 brigades transfer + history **SCREEN** (`/workspace/workforce/shifts/brigades`); dated membership API landed. Class stays **SCREEN** (not SHOW / not SHIPPED). |
| 2026-10-23 | DH-POL-01 SuperAdmin `/super-admin/reference` and FC-REF-01 `/settings/reference-data` **SCREEN** (UAT open, not SHOW, not SHIPPED). Data Hub process stays HEADLESS. AC-DH-POL Scaffold 🟡. Edition `mvp`, `pilot_ready: false`. |
| 2026-09-23 | Platform Workforce lists: EraListWorkspace/EraDataGrid fill + empty row; ModalShell footer stripe removed; roster vs timesheet copy. Class stays **SCREEN** (not SHOW / not SHIPPED). |
| 2026-09-21 | Platform Workforce UI hygiene: nested shifts/attendance SCREENs; employments server q; modals for import/bulk/materialize; Status=API (not SHOW / not SHIPPED). |
| 2026-10-04 | RET-RBAC-01, CRM-RBAC-01, WS-RBAC-01, AS-RBAC-01, CN-RBAC-01, LOG-RBAC-01 Variant A access matrix `/admin/access` **SCREEN** (not SHOW); AC-*-RBAC out of BE rollup; UAT open. |
| 2026-09-20 | BANK-RBAC-01 Bank Variant A ops matrix **SCREEN** (not SHOW); AC-BNK-RBAC out of BE rollup. |
| 2026-09-18 | FIN-RBAC-01 Finance Wave 5 CP grant doors **SCREEN** (not SHOW); AC-FIN-RBAC out of BE rollup. |
| 2026-09-18 | P2 density: FIN-EMAS / roster / orders / group dual-VÖEN copy+preview stay **SCREEN** (not SHIPPED); Demo/Pilot unchanged. |
| 2026-09-18 | P1 operator gaps: FIN-EMAS-01 / CP-WF-ATT-01 / CP-WF-SEC audit stay **SCREEN** (not SHIPPED); queue/attendance/audit label polish; group→Finance handoff. Demo/Pilot unchanged. |
| 2026-09-17 | Platform CP-WF-ATT-01 attendance FaceID **SCREEN** (`/workspace/workforce/attendance`); COVERAGE Status=API until field tablet UAT. |
| 2026-09-07 | Platform public IA: guest `/` hub + `/satellites/[slug]` + `/pricing` catalog/meters (SCREEN marketing, not SHOW). |
| 2026-10-29 | HOT-AG-COMM-01…04 agency commission hub **SCREEN** (`/distribution/agency-commission`); out of Hotel SHOW until Demo/TE; Gate/Pilot unchanged. |
| 2026-10-28 | HOT-CL-06 restored on COVERAGE_MATRIX (folio-only honesty); UI class SHOW unchanged; no Gate/Pilot/edition move. |
| 2026-09-07 | HOT-CL-06 + HOT-AGP-04 statement SHOW; company CL SHIPPED with line statement. |
| 2026-09-07 | HOT-CL-06 company CL moved to own `/front-cash/company-ledger` (Opera IA split from agency-ledger tabs). |
| 2026-08-30 | Clinic Nafta card wave SCREEN: intake checklist (`PKG-NAFTA-INTAKE`), physio empty-catalog/Solyuks, Baku `#23` clock — UAT open; not SHOW / not GA. |
| 2026-08-23 | HOT-TOUR-01 guest tours SHIPPED as SCREEN (`/tours` + `/fleet`); still out of Hotel SHOW rollup. |
| 2026-08-27 | HOT-06 outbox drain + clinic `/reception/extra-tickets` SCREEN (dual-run). Hotel write remains HEADLESS (extension). Reverse folio ADR accepted. |
| 2026-08-28 | SaaS Wave 6: HOT-06 lab — SuperAdmin EW policy + clinic Issue-ticket **SHOW**; extension SPA Insert still HEADLESS; not SHIPPED. |
| 2026-08-28 | SaaS Wave 7: Placement lab hop CI (SHARED→DEDICATED advance); CP-PLACE SCREEN; AC-CP-TOPO still 🟡. |
| 2026-08-22 | HOT-HK-01…05 Nafta HK deepen SCREEN (policy + needed-by); UAT §34 not signed. |
| 2026-08-20 | Clinic patient card: ICD-10 after contraindications (CLI-39 SCREEN); contraindications collapsed by default. |
| 2026-08-19 | D6 modal CRUD closeout: Logistics `/trips` create flow moved into `ModalShell`; all thin-industry PARTIAL CRUD rows cleared to SCREEN. |
| 2026-08-19 | D5 modal CRUD closeout: Wholesale import-orders create flow moved into `ModalShell`; UI class to SCREEN. |
| 2026-08-19 | D4 modal CRUD closeout: Construction `/projects` create and `/projects/[id]` subcontractor claim moved to modal flows; UI class to SCREEN. |
| 2026-08-19 | D3 modal CRUD closeout: CRM create-lead and admin import now run via `ModalShell`; UI class to SCREEN, WA vendor unchanged. |
| 2026-08-19 | D2 modal CRUD closeout: Retail admin replenishment table + supplier-match modal/i18n now SCREEN; Demo/Pilot unchanged. |
| 2026-08-19 | D1 modal CRUD closeout: F&B admin (`/admin/menu`, `/admin/tables`, `/admin/settings`, `/admin/daily-menu`) and Auto admin/ops (`/admin/settings`, `/appointments`, `/work-orders`) now SCREEN; Demo/Pilot unchanged. |
| 2026-08-19 | HOT-RPT-01/02 Management Reports W1–W3 SCREEN (out of Hotel SHOW rollup); email cron HEADLESS. |
| 2026-08-20 | HOT-AGP-01/02/03 Agency portal + FO inbox SCREEN (out of Hotel SHOW rollup); AC-HOT-AGP 🟡. |
| 2026-08-18 | Waves A–C: OPEN + Placement screens (NONE→SCREEN); HOT-06 + BANK-REF HEADLESS; MDM re-audit (CRM Done, others no person SoR); Finance/Platform UAT UI lists added — Demo unchanged. |
| 2026-08-18 | Board created. Snapshot from COVERAGE + Product-Readiness + OPEN/TOPO honesty. LOCAL_UAT MDM Missing on thin satellites marked confirm. |
