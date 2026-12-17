**Closeout (2026-12-17 CLI-57 v3 compact cards):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Assigned rows are one 48px line (name and stepper). Paid-only rows use that line in red. Day cells are 26px squares (23 stay slots) with dashed block dividers; the balance and assigned columns take the remaining width. Zone, time, cabin, and note stay on the click form. No field negative path and no UAT punch → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-17 CLI-57 v3 window layout):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. The super-admin window now matches the production assign modal: package balance (replace, return, all, plus), department accordion, a compact name-and-stepper row, with paid-only rows in red, and one stay table for dots and load. The date dropdown uses the day label. Planner, service, and their tests are unchanged. Unit `__tests__/package-assign-v3-view.spec.ts` covers day tone, department groups, the paid-only card, and unpaid amount. There is no field negative path and no UAT punch → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-16 CLI-57 super-admin assign v3):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Settings `allowPaidSameDayRepeat` and `paidPlacementMode` are stored only. `v3/session-params` edits future unstarted zones in place and creates no `PatientContraindication`. Preview writes nothing. Commit names only the orders in the plan. The v3 board shares one bath streak across `rhythmGroup` when that group is set, and otherwise uses `seriesId`. The super-admin window sits beside +. There is no field negative path and no UAT punch → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-16 CLI-58 bath rhythm cohort):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Hard-series streak, rest, anchor, gap reset, and neighbor mode use `rhythmGroup` when set, otherwise every member of the series. `weeklyCap` stays per series. `fillsRestDays` stays per code. Unit `bath-calendar` shared series rhythm. v3 preview uses the same cohort (`package-assign-v3.service`). No field UAT → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. Migration `20261216120000_procedure_day_series_rhythm_group` adds nullable `rhythm_group` and does not update rows. `era-readiness-matrix` N/A.
**Closeout (2026-12-16 CLI-57 bug 501, per-day miss reasons):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. A missed package session lists every checked civil day with its own reason (`days[]`). `same_day` counts only a seated row (`PROPOSED` without a cabin does not). `POST …/package-assign/commit` audits `misses[]` including those days. The existing modal shows the day lines (az/ru/en). No free cabin/staff windows in the reason. Units: `procedure-slot-scan`, `guest-day-occupancy`, `package-assign-seat-settle`, `package-assign-miss-reason`, `package-assign-audit-misses`. No field UAT → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A. No schema change.

**Closeout (2026-12-16 CLI-57 hotfix, quota recalc keeps transfers):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. `recalcProgramQuotas` writes each source line as `max(knotTotal − netTransferredOut, quotaUsed)` (ProgramQuotaTransfer out minus returns). XFER lines stay. `transferBathQuota` refuses `INSUFFICIENT_UNUSED` past that remainder. Card envelope is source quota plus XFER children. Unit `program-quota` + Postgres `package-assign-integrity`. No field UAT → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A. No data migration.


**Closeout (2026-12-15 CLI-57 hotfix, quota transfer contraindication):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. `Əvəz et` (`transferBathQuota`) no longer writes a `FULL_BODY` `PatientContraindication`; the reason stays on `ProgramQuotaTransfer`. Guard and override unchanged. Unit `transfer-no-contraindication` + integrity integration. No field UAT → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-15 CLI-57 hotfix, ambulatory walk-in extras):** No new Scaffold ✅. AC-CLI-ASSIGN and AC-CLI-COURSE-NOROOM stay 🟡. The no-program assign snapshot returns `staySeatMax` = working days to `plannedEndsOn` instead of 0, so the modal no longer refuses every extra for an ambulatory walk-in (no package by design). Server extras checks and billing are unchanged. Unit `walkin-no-program-stay-seat`. No field UAT → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-15 CLI-57 hotfix, package card remaining):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. The procedure package card remaining counts live seats (`packageCardRemainingByLiveSeats`, shared with the Save check), so an unmarked OPEN `SCHEDULED` row holds a place on the card (case 1004). Billing burn and `quotaUsed` sync are unchanged. Unit `package-quota-remaining`. No field UAT → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 CLI-23 review):** No new Scaffold ✅. There is no new PRD AC sentence. Negatives: `listener_bind_test.go` (same device type with another name stays unbound; server fields do not replace port or ACK), `lis-device-import.spec.ts` (empty map on an existing device does not take the template), `lab-sample-card.spec.ts` (a fully unrecognised sample is not placed on an open panel; a recognised sibling still hosts the extra code), `lab-distributor-null-device.spec.ts` (null `lisDeviceId` resolves by connector and listener name, otherwise `NO_DEVICE`), `lab-raw-results.service.spec.ts` (a resend without `lisDeviceId` after backfill is a duplicate), `lis-device-backfill.spec.ts` (dry-run reports a `dedupeKey` collision and apply does not abort), `incomingMerge.spec.ts` and `patients_unmatched_test.go` (operator note, otherwise instrument sample reference). AC-CLI-LAB stays ✅ ops-only. CLI-23 stays **API**/SCREEN/🟡 External residual. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 stay room):** No new Scaffold ✅. AC-CLI-ASSIGN-LEDGER and AC-CLI-REV stay 🟡. Lab orders, visits, paid punches, the assignment ledger and its print, the lab list, the extra-ticket room filter, cashier folio, and visit-exam print read `ClinicalEpisode.roomNumber`. A visit with no episode still uses `Visit.roomNumber`. Header copies stay in the schema. Units `patient-assignment-ledger` and `paid-punch-report`. No field UAT → not Scaffold ✅. CLI-63 / CLI-64 stay SCREEN. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 CLI-23 connector 0.5.2):** No new Scaffold ✅. Per-code map dialog (`codeMapRows.spec.ts`). Sample filter across the three tabs (`sampleFocus.spec.ts`). A packet with only unknown tests and a patient id stays on Uyğunsuz (`patients_unmatched_test.go`). AC-CLI-LAB stays ✅ ops-only. CLI-23 stays **API**/SCREEN/🟡 External residual. Gate/Pilot/`clinic.yaml` untouched. Release workflow not dispatched. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 CLI-23 dedupe and sample window):** No new Scaffold ✅. `storeRawResults` treats the connector dedupe key and the device dedupe key as one message. Backfill rewrites `dedupeKey` when it sets `lisDeviceId`. `rematchUnrecognizedAfterCodeMaps` also takes null-`lisDeviceId` rows of that connector when the listener name matches, and stamps `lisDeviceId` before distribution. Sample move and unmatch run in one transaction and skip another Asia/Baku day. A sample with no recognised code stays off the patient panel. An unrecognised code that shares a sample with a recognised row stays on that panel. Negatives: `lab-raw-results.service.spec.ts`, `lab-device-results-rematch.spec.ts`, `lab-move-result.service.spec.ts`, `lab-sample-card.spec.ts`. AC-CLI-LAB stays ✅ ops-only. CLI-23 stays **API**/SCREEN/🟡 External residual. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 CLI-23 connector sample):** No new Scaffold ✅. Listener sync omits send mode and binds ids by name without copying a port. A packet with only unrecognised codes stays on Uyğunsuz. The sample id is the operator note, otherwise the instrument sample reference. Board move buttons are on the sample header. Negatives: `listener_sync_test.go`, `devicetype/type_test.go`, `boardPanels.spec.ts`. AC-CLI-LAB stays ✅ ops-only. CLI-23 stays **API**/SCREEN/🟡 External residual. Gate/Pilot/`clinic.yaml` untouched. Release workflow not dispatched. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 CLI-23 device-type registry):** No new Scaffold ✅. Server dictionary ids replace exact vendor/model/protocol equality. Mythic `GRA`/`GRA%` resolve to `NEUT#`/`NEUT%` and `PCT` to `PLT-PCT` for both the connector short strings and the seed triple. Listener upsert does not rewrite an existing runtime config. Backfill dry-run writes nothing; apply skips `DISTRIBUTED` rows and rows that already have a `LabResult`. Sample move updates every row in place and does not append `|relink:`. Negatives: `lis-device-type.spec.ts`, `lis-device-backfill.spec.ts`, `lis-code-map-upsert.spec.ts` (comma), `lab-move-result.service.spec.ts`. AC-CLI-LAB stays ✅ ops-only. CLI-23 stays **API**/SCREEN/🟡 External residual. Gate/Pilot/`clinic.yaml` untouched. Release workflow not dispatched. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 CLI-47 / CLI-SVC-CONS-01):** No new Scaffold ✅. There is no PRD AC sentence for service consumables. Unit negatives: `consumable-delivery.spec.ts` (AUTO split, night-audit lines stay off the revenue event, DIRECT stock event only for a department), `service-consumable-basis.spec.ts` (PER_COLLECTION dedupe, recollect key, empty visit BOM). Postgres: `package-assign-integrity.integration.spec.ts` still completes a department procedure and writes `ConsumableUsage`. Missing hotel org is FLAGGED and does not block the nurse. Unknown hotel SKU still rejects the whole day document. CLI-47 and CLI-SVC-CONS-01 stay 🟡 and out of the Scaffold BE rollup. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 CLI-57 substitute daily cap):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. A bath or paraffin substitute spends the daily cap of the target SKU's native package block in the course snapshot. Several memberships: the predecessor block when the SKU is in it, otherwise the first `blockCode` ascending. Two different substitutes of the same predecessor may share a day when that block still has room. The same SKU is still once per day. A target SKU in no block has no block daily cap. Predecessor and XFER remaining counts stay. Paid extras stay off the block cap. Units: `__tests__/daily-package-cap.spec.ts`, `__tests__/procedure-slot-scan.spec.ts`, `__tests__/open-attendance.spec.ts`. No field UAT → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 CLI-57 clinical safety):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Commit and extras refuse a contraindicated zone before any write. An inactive catalog procedure cannot be newly assigned; an existing order still shows and completes. Sites and physio fields are checked on the server. **2026-12-15 hotfix:** an apply mode sent with fewer than two sites is ignored (normalized to `null`), not refused. One save is at most 40 lines. A past start is refused (yesterday stays legal only on the first save of an empty course). An extra with no catalog price is `PRICE_MISSING`. Card error codes are az/ru/en. Postgres: `package-assign-safety.integration.spec.ts`. No field UAT → not Scaffold ✅. Chief-doctor override is `api:contraindication.override` plus a reason; everyone else still gets a hard refusal. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 CLI-57 money and card integrity):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Paid extras past a shorter checkout are cancelled with the existing folio reverse; unpaid extras leave the open bill. `deletePendingExtra` on another episode is 404 `EPISODE_MISMATCH` and does not delete. Card remaining and billing use `countEntitlementUsage` (`noShowBurnsQuota !== false`). A yesterday start completes through `completeProcedureOrder`. Card GET does not write. Bath quota transfer is a conditional increment. A rejected extra batch does not take a receipt number. Postgres: `package-assign-integrity.integration.spec.ts`. No field UAT → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-13 CLI-57 atomic commit):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. One `POST …/package-assign/commit` under an episode lock; unplaced sessions are not stored; open is read-only; masseur miss keeps the old slot; replace and adjust stay in one transaction. Postgres negatives in `package-assign-atomic.integration.spec.ts`. No field UAT → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 CLOSED_UNPAID in-house labs):** No new Scaffold ✅. AC-CLI-OPS and AC-CLI-LAB stay ✅. AC-CLI-KPI and AC-CLI-EPISODE stay 🟡. The 00:30 sweep does not close lab/imaging orders while the episode is OPEN. Checkout `closeUnpaidExtras` writes `CLOSED_UNPAID`. The episode card shows that status. Units `closed-unpaid-select`, `closed-unpaid-sweep`. No field UAT → not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-13 settings chips):** No new Scaffold ✅. `/admin/settings` is seven chips. `?chip=working-hours` opens procedures. No new PRD sentence and no field UAT. AC-CLI-PT stays ✅, AC-CLI-CAP stays ✅, AC-CLI-EPISODE / AC-CLI-OPEN-ATTEND / AC-CLI-GROUP-HOLD / AC-CLI-RBAC stay 🟡. CLI-59 stays SCREEN. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-13 CLI-17/53 owner cash + bonus blocks):** No new Scaffold ✅. AC-CLI-KPI / AC-CLI-BONUS stay 🟡. Hero cash is paid-and-completed plus prepaid still-open; cancelled, no-show, closed-unpaid, and awaiting pay stay out even when `paidAt` remains. Bonus settings are custom blocks; a saved schedule without `blocks` keeps its doctors and percents. Unmapped paid extras land on `other`. Units `executive-day-blocks`, `closed-unpaid-select`, `bonus-schedule`, `bonus-category-of-procedure`. No field UAT → not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-12 UI pixel diffs):** No new Scaffold ✅. `npm run test:ui:pixel` compares Linux screenshots of patient register, patient edit, appointment, lab order, reception, cashier, doctor desk, and the lab board. There is no PRD AC sentence, so it stays off Scaffold ✅. CLI-DOCTOR-DESK stays SCREEN. No AC row is reopened. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-12 UI geometry smoke):** No new Scaffold ✅. Negatives live in `e2e/ui-geometry/specs/self.spec.ts`, but there is no PRD AC sentence, so the smoke stays off Scaffold ✅. CLI-DOCTOR-DESK stays SCREEN. No AC row is reopened. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-12 CLI-57 quota PROPOSED sync):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Unseated in-package `PROPOSED` does not burn remaining (snapshot = extras burn list). A hidden block that lists the SKU still has remaining. Add asks before paid overflow. 409 `QUOTA_REMAINING` names the procedure and the remaining count; the rejected paid draft moves back onto the package. Units `package-quota-remaining` / `extras-assign-quota`. No field UAT → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-11 CLI-70 group hold screen):** No new Scaffold ✅. AC-CLI-GROUP-HOLD stays 🟡 and **out of Scaffold BE rollup**. The manage panel moved to `/admin/settings`; `/sanatorium/resources/load` keeps the hatch only. No new PRD sentence and no field UAT. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 page column):** No new Scaffold ✅. The shared page inset has no PRD AC sentence and no negative path, so it stays off Scaffold ✅. The resource matrix stays full width of that column; its title is the same PageHeader. No AC row is reopened. Actor columns in COVERAGE stay as they are. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-12 CLI-23 agent 0.5.1):** No new Scaffold ✅. The board window, closed-panel card, unmatched parity, HL7 micro unit, packet size, and profile-template boot upsert are field behavior on the existing connector and `/lis/*`. Negatives: `lab-patient-board-index.spec.ts` (receivedAt range, single `date`), `lab-patient-board-lanes.spec.ts` (COMPLETED panel read-only), `ensure-lis-profile-templates.spec.ts`, `lis-code-map-templates.spec.ts` (code `70` → IGE-TOT, AST/ALT ignored), connector `hl7_micro_unit_test.go`, `packets_size_test.go`, `connector_unmatched_summary_test.go`, frontend `boardPanels.spec.ts`, `incomingMerge.spec.ts`, `labValueDisplay.spec.ts`, `unmatchedTests.spec.ts`, `listDeviceNames.spec.ts`. There is no new PRD AC sentence, so Scaffold stays off ✅. AC-CLI-LAB stays ✅ ops-only. CLI-23 stays **API**/SCREEN/🟡 External residual (`docs/UAT-APP-V0.5.1.md` field open). Gate/Pilot/`clinic.yaml` untouched. Release workflow not dispatched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 CLI-23 agent 0.5.0):** No new Scaffold ✅. Server dictionary, closed-order **Bağlanıb**, and the **Mindray BS-240Pro** label are field behavior on the existing connector. Go negatives: `TestClinicDev9459ConfigDictionaryAndRawResults`, `TestCodeMapFromClinicConfigCache`. Frontend: `deviceLabels.spec.ts`. There is no new PRD AC sentence, so Scaffold stays off ✅. AC-CLI-LAB stays ✅ ops-only. CLI-23 stays **API**/SCREEN/🟡 External residual (`docs/UAT-APP-V0.5.0.md` field open). Gate/Pilot/`clinic.yaml` untouched. Release workflow not dispatched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 CLI-70 group hold):** No new Scaffold ✅. AC-CLI-GROUP-HOLD is 🟡 and stays **out of Scaffold BE rollup**. Unit negatives exist (`group-hold.spec.ts` slot skip / RESERVE_N / auto-release; `group-hold-release.spec.ts` second pass writes no second audit) but there is no PRD AC sentence and no field UAT, so Scaffold stays off ✅. The panel now uses `Field` / `FieldSelect` / `DatePicker`; that is not a new AC. The hotel placement route requires `CLINIC_BRIDGE_SECRET` and names that key when it is missing. AC-CLI-OPS and AC-CLI-SAN stay ✅ (existing paths only consume the hold). Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 POS bridge secret):** No new Scaffold ✅. Production clinic settlement, billing router, and Elektraweb outbox read only `POS_BRIDGE_SECRET` and do not borrow `CLINIC_BRIDGE_SECRET`. There is no PRD AC sentence for that split, so it stays off Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-07 CLI-26 matrix drag reasons):** No new Scaffold ✅. AC-CLI-OPS stays ✅ (SHIPPED deepen). `PATCH …/reschedule` returns 409 with the slot code (`PATIENT_REST` separate from `RULE`; `PAST`; `NOT_SCHEDULED`) instead of an uncaught 500. Units `procedure-slot-scan` (overlap → `patient_rest`) and `cli-ops-negative` (`handleRouteError` 409). No new PRD sentence and no field UAT of the drag → does not reopen Scaffold. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-07 CLI-23 saved lab-result correction):** No new Scaffold ✅. COMPLETED/PUBLISHED «Düzəlt» and `/lis/patient-board` MANUAL save write `LabResult` in place (status kept) and append a DISTRIBUTED `LabRawResult` for audit; the previous flag is not copied, so a CRITICAL value corrected into the catalog range becomes NORMAL (`enrichResultLines`). Unchanged value returns 409. Device row with a different value stays CONFLICT. Negative path: `era-clinic/src/domain/lab/__tests__/lab-saved-result-correction.spec.ts`. AC-CLI-LAB stays ✅ ops-only (deepen, not a new AC). CLI-23 stays **API**/SCREEN/External residual (`UAT-APP-V0.4.7.md` field open — not Scaffold ✅). Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-07 CLI-57 Saxla partial seat + form slot guard, PR #18 `cc5aeab`):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. One parameters form stays until Add or Cancel (left-column +, Hamısı, Əvəz et, catalog + disabled; form cancel clears only that slot). A seating error after SCHEDULED rows returns 200 + `unplaced` (409 only when nothing seated); `package_assign_failed` is audited before the 409 body; past the 20s budget the tail is `no_slot`. Units `package-assign-save-lines` / `package-assign-seat-settle` / `package-assign-toasts-outcome`. Negative paths are unit-only (open form is not replaced; cancel keeps two bath drafts; zero seated stays conflict). No field UAT → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-07 CLI-23 sample card + column sort):** No new Scaffold ✅. Pinning a later analyte to the order that already holds `labOrderIdHint`, and one unordered card per sample key, are field behavior. Unit negatives exist (`lab-sample-card.spec.ts`, Finecare OBR-3 spaces/`^`, Mythic SID fallback, manual id kept when orders cannot load) but there is no PRD AC sentence, so Scaffold stays off ✅. AC-CLI-LAB stays ✅ ops-only. CLI-23 stays **API**/SCREEN/🟡 External residual. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-07 CLI-23 agent 0.4.8 sleep/wake):** No new Scaffold ✅. Live analyzer reconnect is field-intent (External residual), not an AC-CLI-LAB ops row. Go negatives exist (`TestSilentDropSameIPReconnect`, `TestPersistErrorSkipsACKAndAllowsResend`, `TestAcceptErrorThenConnection`, `TestResultIdentityDedupe`) but there is no PRD AC sentence for sleep/wake, so Scaffold stays off ✅. AC-CLI-LAB stays ✅ ops-only (not live HL7). CLI-23 stays **API**/SCREEN/🟡 External residual (`UAT-APP-V0.4.7.md` field open). Gate/Pilot/`clinic.yaml` untouched. Windows exe not built here. `era-readiness-matrix` N/A (no API level or DELIVERY %).


**Closeout (2026-12-07 CLI-23 agent 0.4.8 manual / ACK / assign):** No new Scaffold ✅. Manual entry, change-ID, short analyzer id, Finecare ACK mirror, and Uyğunsuz Enter ID for packet and outbox rows are field fixes. Negative paths exist in unit tests (short id rejected; bare vs MLLP ACK; unknown unmatched id is `not_found`). Live analyzer UAT is still open, so this stays External, not Scaffold ✅. AC-CLI-LAB stays ✅ ops-only. CLI-23 stays **API**/SCREEN. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 CLI-23 instrument clock):** No new Scaffold ✅. When an analyzer timestamp is more than 24h from connector receipt, ingest stores the connector receipt time in `observedAt` and the analyzer time in `rawFrame.deviceObservedAt` (`lab-instrument-clock.spec.ts`, both the within-a-day and the 2029 cases). No new column. Not in the nightly connector rollout. AC-CLI-LAB stays ✅ ops-only. CLI-23 stays **API**/SCREEN. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A. ADR `docs/adr/clinic/lis-instrument-clock.md`.


**Closeout (2026-12-06 CLI-23 LIS v0.4.7 UAT):** No new Scaffold ✅. Board keeps one ordered lab line per item (`isLabBoardItem`; imaging/ECG off the board — negative `lab-patient-board-lanes.spec.ts`); status `NO_DEFINITION` when the catalog has no analytes; overlapping analyte copies to each other panel, a repeat of the same service does not. Agent `0.4.7`: old server without `board.panelStatus` is view-only (no default Gözləyir); partial send needs confirm including HTTP 409. AC-CLI-LAB stays ✅ ops-only; CLI-23 stays **API**/SCREEN/External residual (`UAT-APP-V0.4.7.md` field open — not Scaffold ✅). Gate/Pilot/`clinic.yaml` untouched. Windows exe not built here. `era-readiness-matrix` N/A.


**Closeout (2026-12-06 CLI-23 resolve throttle enforced):** No new Scaffold ✅. `GET /v1/connector/resolve` now runs `ThrottlerGuard` (30/min per IP+orgCode → 429; other orgCode and other IP stay independent). Negative path covered by `connector-resolve.controller.spec.ts`. AC-CLI-LAB stays ✅ ops-only; CLI-23 stays **API**/SCREEN/External residual. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-06 CLI-23 LIS v0.4.5 second-pass):** No new Scaffold ✅. Agent deepen: `PickDirectory` + settings dirty/URL; About/Audit group/Port table/event-log caption; toolbar Tarix/Bu gün; `frames_dir_test` RawCode fix. AC-CLI-LAB stays ✅ ops-only; CLI-23 stays **API**/SCREEN/External residual (`UAT-APP-V0.4.5.md` field open). Live Mindray LYMPH#/MXD#/NEUT# value proof still open. Gate/Pilot/`clinic.yaml` untouched. Needs clinic image + agent rebuild together (verify-exe 0.4.5 OK). `era-readiness-matrix` N/A.


**Closeout (2026-12-06 CLI-23 LIS v0.4.5 UI polish):** No new Scaffold ✅. Agent **`0.4.5`**: shell-frame 100vh; 3 settings windows; tabs/Ctrl+Tab; MenuBar Alt/hover; DialogFrame Esc; login quit policy; logout vs quit labels; board value/range display; clinic board unique `testCount` + device fallback + `decimals`. AC-CLI-LAB stays ✅ ops-only; CLI-23 stays **API**/SCREEN/External residual (`UAT-APP-V0.4.5.md` field open). Gate/Pilot/`clinic.yaml` untouched. Needs clinic image + agent rebuild (local verify-exe 0.4.5 OK). `era-readiness-matrix` N/A.


**Closeout (2026-12-05 CLI-23 agent send-mode SoR):** No new Scaffold ✅. Agent Göndərmə rejimi: server policy SoR; `SetLocalSendMode` rejects soften; mismatch shows server + warn; CAPTURE_ONLY only in Texnik (`AllowedLocalModes` + dialog). AC-CLI-LAB stays ✅ ops-only; CLI-23 stays **API**/SCREEN/External residual (`UAT-APP-V0.4.4.md` field open). Gate/Pilot/`clinic.yaml` untouched. Needs agent rebuild (local verify-exe 0.4.4 OK). `era-readiness-matrix` N/A.


**Closeout (2026-12-05 CLI-26 matrix cabin-rest + name sort + CLI-23 LIS list-shell + second-pass):** No new Scaffold ✅. Matrix: `resourceGap` as dashed cabin-rest cells; rows `Resource.name` asc; ADR time-layers amend. LIS list-shell; second-pass: connectors dead-tab reset; labels modal draft clear; DELIVERY sync. AC-CLI-OPS stays ✅ (SHIPPED deepen); AC-CLI-LAB stays ✅ ops-only; CLI-23 stays **API**/SCREEN (`UAT-APP-V0.4.4.md` field open). Gate/Pilot/`clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §4 cabin-rest. `era-readiness-matrix` N/A.


**Closeout (2026-12-05 CLI-23 LIS v0.4.2…0.4.4):** No new Scaffold ✅. Agent **`0.4.4`** shell/dialogs/CSV/diagnostics + **0.4.3** quit/URL/checkout-grace (`20261205180000_*`) + visit-complete stay gate + Mindray OBX + orch resolve throttle. AC-CLI-LAB stays ✅ ops-only; CLI-23 stays **API**/SCREEN/External residual (`UAT-APP-V0.4.4.md` field open). Gate/Pilot/`clinic.yaml` untouched. Needs migrate `20261205120000_*` + `20261205180000_*` + clinic image + agent rebuild. `era-readiness-matrix` N/A.


**Closeout (2026-12-05 CLI-23 LIS v0.4.1 UX + versions):** No new Scaffold ✅. Agent **`0.4.1`** + clinic buffer versions/policy/Düzəlt-via-buffer/`lis.result.reassign`/confirm-auto defaults + web LIS polish. AC-CLI-LAB stays ✅ ops-only; CLI-23 stays **API**/SCREEN/External residual (`UAT-APP-V0.4.1.md` field open; Gələnlər E2E thin). Gate/Pilot/`clinic.yaml` untouched. Needs migrate `20261205120000_lis_v041_versions_policy` + clinic image + agent rebuild. `era-readiness-matrix` N/A.


**Closeout (2026-12-05 ship PR #517 staging `add8efee71`):** No new Scaffold ✅. CLI-57/58 leftover PROPOSED park + CLI-23 register `session.sub` landed (`clinic:dev-add8efe`). AC-CLI-ASSIGN stays 🟡; AC-CLI-LAB stays ✅ ops-only; CLI-23 stays **API**/SCREEN. Gate/Pilot/`clinic.yaml` untouched. Staging clinic image + public smoke landed. `era-readiness-matrix` N/A.


**Closeout (2026-12-05 CLI-57/58 day-series leftover PROPOSED park):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Day-series create stamps stubs on checkout (not Saxla today); `seatDaySeriesOrders` parks unpinned leftovers off the pin day + `occupancyExcludeIds` so PROPOSED cannot `same_day`-bite pins. Units `guest-day-occupancy` (`occupancyNotInIds`). No field UAT → not Scaffold ✅. Gate/Pilot/`clinic.yaml` untouched. Staging `add8efee71` (PR #517). `era-readiness-matrix` N/A.


**Closeout (2026-12-05 CLI-23 connector self-register `session.sub`):** No new Scaffold ✅. Nest register/admin LIS actors use `session.sub` for `createdByUserId` (staging 500 was empty `userId`); agent clears fake PENDING; unit missing-userId. AC-CLI-LAB stays ✅ ops-only; CLI-23 stays **API**/SCREEN/External residual (`UAT-APP-V0.4.md` field open). Gate/Pilot/`clinic.yaml` untouched. Staging `add8efee71` (PR #517). `era-readiness-matrix` N/A.


**Closeout (2026-12-05 CLI-23 agent 0.4.0 rebuild):** No new Scaffold ✅. Connector OpsUI build fix only (`listenersInService` i18n + SaveSettings `errors` null-safe; verify-exe 0.4.0). AC-CLI-LAB stays ✅ ops-only; CLI-23 stays **API**/SCREEN/External residual (`UAT-APP-V0.4.md` field open). Gate/Pilot/`clinic.yaml` untouched. Local `bin/era-lab-connector.exe` refreshed. `era-readiness-matrix` N/A.


**Closeout (2026-12-05 ship PR #516 staging `c3632ce0d8`):** No new Scaffold ✅. CLI-12/23 lab-orders Open/Eye/create → `LabOrderWorkflowModal` restore landed; `/lis/patient-board` stays LIS buffer nav. AC-CLI-LAB stays ✅ ops-only; CLI-23 stays **API**/SCREEN. Gate/Pilot/`clinic.yaml` untouched. Staging clinic image + public smoke landed. `era-readiness-matrix` N/A.


**Closeout (2026-12-05 CLI-12/23 lab-orders workflow restore):** No new Scaffold ✅. `/lab-orders` lanes Open/Eye/create → `LabOrderWorkflowModal` (manual/Word → `LabResult`/BL); `/lis/patient-board` remains CLI-23 buffer desk. AC-CLI-LAB stays ✅ ops-only; CLI-23 stays **API**/SCREEN/External residual. Gate/Pilot/`clinic.yaml` untouched. Staging `c3632ce0d8` (PR #516). `era-readiness-matrix` N/A.


**Closeout (2026-12-05 ship PR #515 staging `b4c41c3786`):** No new Scaffold ✅. CLI-26 SA past-attend / A NO_SHOW / A Restore SHIPPED deepen + CLI-23 `patientRefCode` deep-link + `/lis/panel-templates` nav SCREEN deepen landed. AC-CLI-OPS stays ✅; AC-CLI-OPEN-ATTEND stays 🟡; CLI-23 stays **API**/SCREEN. Gate/Pilot/`clinic.yaml` untouched. Staging clinic image + public smoke landed. `era-readiness-matrix` N/A.


**Closeout (2026-12-05 CLI-23 patientRefCode deep-link + LIS nav reorder):** No new Scaffold ✅. CLI-23 stays **API**/SCREEN/External residual. `/lis/patient-board` keeps the same board APIs and MANUAL edit with `patientRefCode` deep-link (not `ref`); LIS nav places **Lab pasiyent lövhəsi** under Diaqnostika and **Panel şablonları** at `/lis/panel-templates`. **Open path later restored** to workflow modal on lab-orders lanes. AC-CLI-LAB stays ✅ ops-only. Gate/Pilot/`clinic.yaml` untouched. Staging `b4c41c3786` (PR #515). `era-readiness-matrix` N/A.

