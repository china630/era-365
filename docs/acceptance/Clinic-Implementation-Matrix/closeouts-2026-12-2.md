**Closeout (2026-12-05 CLI-26/62 SA past attend + Ozon OPEN):** No new Scaffold ✅. AC-CLI-OPS stays ✅ (SHIPPED deepen; unit `admin-matrix-attendance` + existing AuthZ). AC-CLI-OPEN-ATTEND stays 🟡 (UAT §11b open → not Scaffold ✅). `POST …/admin-past-attend` WAS/WAS_NOT; nurse Late+list + matrix OPEN; nurse SA autocomplete (no DEMO banner); SVC-OZONTERAPIYA openAttendance + `convert-ozon-to-open-attendance.mjs`. Gate/Pilot/`clinic.yaml` untouched. Staging `b4c41c3786` (PR #515). Staging ozone already had 0 movable FIXED rows. `era-readiness-matrix` N/A.


**Closeout (2026-12-05 CLI-26 SA matrix A NO_SHOW / A Restore + second-pass):** No new Scaffold ✅. AC-CLI-OPS stays ✅ (SHIPPED deepen; existing AuthZ negatives + new unit guards). Platform SuperAdmin matrix second-row: `POST …/admin-no-show` (FIXED+seated; OPEN refused/UI hide) + `POST …/admin-restore` (CHECKED_IN|NO_SHOW→SCHEDULED; COMPLETED refused); **A-Pay** UI stub only; empty `ROOM_CHANGED`/`GUEST_MOVED` no room wipe. Units `admin-matrix-attendance` + guest-departed room guards. Gate/Pilot/`clinic.yaml` untouched. Staging `b4c41c3786` (PR #515). `era-readiness-matrix` N/A.


**Closeout (2026-12-04 ship PR #514 staging `bf55ec99`):** No new Scaffold ✅. CLI-26 night-sweep opt-in + hour SHIPPED deepen landed (`noShowNightSweepEnabled` default off; `noShowNightSweepHour` HH:30; Settings Cron). AC-CLI-OPS stays ✅. Gate/Pilot/`clinic.yaml` untouched. Staging clinic image + migrate landed. `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-26 night-sweep hour second-pass):** No new Scaffold ✅. AC-CLI-OPS stays ✅. Module-map/UAT/ECOSYSTEM: `hour_mismatch` in-process only (HTTP enabled-only); day-close i18n no hard 00:30; Cron hour editable while flag off. Gate/Pilot/`clinic.yaml` untouched. Staging `bf55ec99` (PR #514). `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-26 night-sweep hour):** No new Scaffold ✅. AC-CLI-OPS stays ✅ (SHIPPED deepen). Tenant `noShowNightSweepHour` 0–23 default 0; Settings Cron hour CatalogField; in-process `:30` + per-org hour match; migrate `20261204210000`; unit clamp/hour. Gate/Pilot/`clinic.yaml` untouched. Staging `bf55ec99` (PR #514). UAT-SMOKE §12. `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-26 night-sweep opt-in second-pass):** No new Scaffold ✅. AC-CLI-OPS stays ✅. SatAdmin actor + DELIVERY/UAT §4a/module-map cron + day-close copy synced; Cron panel load-fail i18n. Gate/Pilot/`clinic.yaml` untouched. Staging `bf55ec99` (PR #514). `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-26 night-sweep opt-in):** No new Scaffold ✅. AC-CLI-OPS stays ✅ (SHIPPED deepen). Tenant `noShowNightSweepEnabled` default false; Settings Cron panel; 00:30/HTTP skip until on; SA day-close ignores flag. Migrate `20261204200000`; unit `no-show-night-sweep`. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging `bf55ec99` (PR #514). UAT-SMOKE §12. `era-readiness-matrix` N/A.


**Closeout (2026-12-04 ship PR #513 staging `9bc3dcd`):** No new Scaffold ✅. CLI-57 card + soft `maxEditableStayGoalQty` SCREEN deepen landed; AC-CLI-ASSIGN stays 🟡 (no field UAT). Gate/Pilot/`clinic.yaml` untouched. Staging clinic image landed. `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-57 card + soft goal second-pass):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Soft on `maxEditableStayGoalQty` only when `seatsInHorizon ≤ stay`; synced UI-short / UI-board / AC cell + hard-vs-editable test wording. Gate/Pilot/`clinic.yaml` untouched. Staging `9bc3dcd` (PR #513). `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-57 card + soft goal):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. `maxEditableStayGoalQty` = hard `maxStayGoalQty` + ≤1 soft when calendar-eligible and `seatsInHorizon ≤ stay`; `bumpLanePlus` uses it (bath/paraffin = physio on soft); hard helper soft-free (anti 7→9); draft anti-sticky stays `remainingStayAdds`. Unit stay-seat-usage; ADR assign-modal + UAT §6d. No field UAT → not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging `9bc3dcd` (PR #513). `era-readiness-matrix` N/A.


**Closeout (2026-12-04 ship PR #512 staging `54bae419`):** No new Scaffold ✅. Synced COVERAGE/UI-board/Sprint for CLI-23 MAIN `/lis/patient-board` (stays **API**/SCREEN; field UAT open), CLI-26 day-close/00:30 (AC-CLI-OPS ✅ deepen), CLI-53/57 bonus+checkout+`transfer-return` (AC 🟡). Gate/Pilot/`clinic.yaml` untouched. Staging clinic image landed. `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-26 second-pass 00:30/day-close/locale):** No new Scaffold ✅. AC-CLI-OPS stays ✅. SA allowlist + permissions null; `both` dryRun `beforeYmd=yesterday`; matrix ProcedureType Latin fallback; load/`PackageAssign` heat `?locale=`; closed-day `bands:[]`; module-map/DELIVERY. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging `54bae419` (PR #512). `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-26 no-show 00:30 + SA day-close + matrix locale):** No new Scaffold ✅. AC-CLI-OPS stays ✅ (deepen; existing negatives + SA 403 on day-close / A check-in). `resolveNoShowSweepYmd` + in-process **00:30 Asia/Baku**; cron/HTTP closes **yesterday** before dayStart; SA `POST /api/admin/procedure-day-close` + Settings panel; matrix `?locale=` catalog overlay (Darsonval az). Units `procedure-day-close-ymd`. Pool empty still ops residual. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §4/§12. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 CLOSED_UNPAID):** No new Scaffold ✅. AC-CLI-OPS stays ✅; AC-CLI-KPI stays 🟡. Past unpaid paid-extras become CLOSED_UNPAID (matrix slot kept, hatched). Package / autoPaidStay untouched. Owner hero = paidAt cash with a status gate; pending excludes past NO_SHOW and CLOSED_UNPAID. Reopen permission for reception. Units `closed-unpaid-select`, `closed-unpaid-sweep`, `executive-day-blocks`. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-26 matrix bar after stay close):** No new Scaffold ✅. AC-CLI-OPS stays ✅ (SHIPPED deepen). `resourceMatrixSlotGone` keeps NO_SHOW/COMPLETED on CLOSED episodes; `closeEpisodes` keeps `roomNumber`; unit `resource-matrix-slot`. No new AuthZ → not reopened Scaffold. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §12. `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-53/57 second-pass):** No new Scaffold ✅. AC-CLI-BONUS / AC-CLI-ASSIGN stay 🟡. `stayFull` soft-success for FIXED `same_day`/`day_full` (no false `PLACE_FAILED`; OPEN excluded); `doctor-fulfillment` + `/reports/procedures-by-doctor` lab/diag side totals; en/ru Yekun i18n. Units package-assign-toasts. No field UAT / AuthZ → not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §6b + by-doctor lab/diag. `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-53/57 paid-extras bonus + checkout same_day ask):** No new Scaffold ✅. AC-CLI-BONUS / AC-CLI-ASSIGN stay 🟡. Bonus month = paid extras only (`amountNet>0`, no catalog on package); category footers AZN; fulfillment lab/diag side totals; Saxla noon-hold/`keepDespiteMiss` includes `same_day`/`day_full` → checkout-morning ask (red toast suppressed). Units package-assign-toasts + bonus-category-of-procedure. No field UAT / AuthZ → not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §6b + bonus Yekun align. `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-17/29/68/53 Owner KPI + bonus money honesty + second-pass):** No new Scaffold ✅. AC-CLI-OPS stays ✅; AC-CLI-KPI / AC-CLI-BONUS stay 🟡. Executive aggregates (`amountPaid`/`Completed`/`Pending`); KPI skeleton; bonus `completedTurnover` + reconcile; second-pass module-map + lab `RESULT_READY` in completed. Units `executive-day-blocks`. No field UAT / AuthZ → not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE home 3 AZN + bonus honesty. `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-23 LIS MAIN patient board + ops UX + second-pass):** No new Scaffold ✅. CLI-23 stays **API**/SCREEN/External residual (`/lis/patient-board` + board index/detail APIs + ordered-service panels + MANUAL edit; connectors/code-map/agent Parametrlər — `UAT-APP-V0.4.md` field UAT still open — not Scaffold ✅; lab-orders open later restored to workflow modal). AC-CLI-LAB stays ✅ ops-only. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image (+ migrate/alias/agent when pending). `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-23/CLI-12 MAIN board acceptance honesty):** No new Scaffold ✅. CLI-23 stays **API**/SCREEN/External residual (`/lis/patient-board` + `GET …/patients/board` + `:ref/board` ordered-service panels + all analytes + MANUAL `POST /api/lis/raw-results`; lab-orders open later restored to workflow modal; A4 `bakuDayBounds` on lab-orders dates — `UAT-APP-V0.4.md` field UAT still open — not Scaffold ✅). AC-CLI-LAB stays ✅ ops-only (board is CLI-23 deepen). Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-04 CLI-23 LIS v0.4 second-pass):** No new Scaffold ✅. CLI-23 stays **API**/SCREEN/External residual (staff raw-results `valueRaw` mapper; board ref normalize; ADR/module-map sync — `UAT-APP-V0.4.md` field UAT still open — not Scaffold ✅). AC-CLI-LAB stays ✅ ops-only. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image + agent rebuild. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 CLI-23 LIS v0.4 buffer/distributor + connector 0.4.0):** No new Scaffold ✅. CLI-23 stays **API**/SCREEN/External residual (`LabRawResult` buffer + distributor; raw-results contract; glossary/decimals; `/lis/*` nav; labelCode; migrator/runbook; agent `0.4.0` — `UAT-APP-V0.4.md` field UAT still open — not Scaffold ✅). AC-CLI-LAB stays ✅ ops-only. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs migrate `20261204*` + clinic image + agent rebuild + cron hooks. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 CLI-30/38 SOFT staff least-load + bath reseat + second-pass):** No new Scaffold ✅. AC-CLI-MD / AC-CLI-SAN stay ✅ (deepen only). `planRosterStaffReassignment` + slot-scan + `pickSoftStaff` SOFT least procedure-type load then overlap; second-pass `ScanAllocation.procedureTypeId` + `loadOccupancyForScan`; units staff-duty-roster; droplet bath STAFF APPLY 2026-12-04…31. No new AuthZ/negative → not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §16. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 CLI-23 connector `0.3.2` thin tails / field-prep):** No new Scaffold ✅. CLI-23 stays **API**/External residual (UNRELEASED reassign API/UI; cron `lis-unmatched-archive`; unmatched event history UI; unrecognized Assign-code + `rematchedCount` — `UAT-APP-V0.3.2.md` field UAT still open — not Scaffold ✅). AC-CLI-LAB stays ✅ ops-only. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs migrate + clinic image + agent rebuild + cron hooks. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 CLI-29/17/68 Owner KPI home layout + second-pass):** No new Scaffold ✅. AC-CLI-OPS stays ✅; AC-CLI-KPI stays 🟡. Executive `blocks.*.byStatusSplit` (proc+lab+diag; free/paid via `inPackage`); Sahibkar tinted cards + mini status tables; visits → İndi; remove wide period status table; Tez keçidlər 4-up; module-map `/` + UI-board CLI-68; units foldLab + executive-day-blocks. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE home belts. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 CLI-23 connector `0.3.2` second-pass):** No new Scaffold ✅. CLI-23 stays **API**/External residual (entity-matrix `lab.unreleased.*` / `lis.unmatched.overview`; hotel settle→fulfill; code-map rematch UNRECOGNIZED; unmatched items+byDevice+lab-orders badge; AssignID `unitConverted`/Digər UI; PatientCard value+unit — analyzer UAT still open — not Scaffold ✅). AC-CLI-LAB stays ✅ ops-only. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image + agent rebuild. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 CLI-26 stay-close NO_SHOW + second-pass):** No new Scaffold ✅. AC-CLI-OPS stays ✅ (existing negatives; deepen only). `closeEpisodes` past+today **FIXED** `SCHEDULED` → `NO_SHOW` (keep booking); **OPEN** day-buckets + future/drafts → `CANCELLED` (no OPEN auto-NO_SHOW burn). Second-pass: stay-checkout snapshot today≠future clear; skip overwrite of `NO_SHOW`. Units `stay-close-procedure-split` + guest-departed. **2026-12-04:** 00:30 yesterday close + SA day-close (non-SA 403) + matrix locale — SHIPPED deepen, does not reopen Scaffold. Droplet read-only: sweep 503 `pool_registry_empty`; DB `NO_SHOW`=0 (ops residual — not AC reopen). Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §12. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 CLI-23 connector `0.3.2` lab workflow):** No new Scaffold ✅. CLI-23 stays **API**/External residual (`LabDeviceResult` storage + release/auto-publish policy + fulfill-from-storage; unmatched sync/summary; agent `0.3.2` Uyğunsuz AssignID→device-results + Close/Archive + Button/Toast; thin `/lab-orders/unreleased`+`/unmatched` — `UAT-APP-V0.3.2.md`; analyzer UAT still open — not Scaffold ✅). AC-CLI-LAB stays ✅ ops-only. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs migrate `20261203140000`+`150000` + clinic image + agent rebuild. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 reports R0 sort chrome):** No new Scaffold ✅. AC-CLI-BONUS / AC-CLI-REV / country stay stay 🟡 (ops chrome only). Sortable headers on `/reports/diagnoses`, `/reports/procedures`, `/reports/paid-punches` (`reportSortMark`; siblings already sorted). No AuthZ/negative path → not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE reports pack. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 CLI-53 bonus turnover columns + Ayarlar + nurse-sheets i18n + second-pass):** No new Scaffold ✅. AC-CLI-BONUS stays 🟡. `/reports/bonus` lines expose `turnoverByCategory` + `coefficient`; UI columns staff / Pay % / category turnover / Dövriyyə / Bonus (derived share-of-total off primary); settings `MODAL_WIDE` + kit inputs/footer; unit `bonus-compute-buckets.spec.ts`. Nurse-sheets session modal status via `receptionSheets.orderStatus` (was broken `resources.*`). **Second-pass:** UAT-SMOKE + module-map + Sprint S-23c false `resources.orderStatus` strings; own `receptionSheets.orderStatus` trio; CLI-12 OpsUI note. No field UAT / AuthZ deepen → not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE bonus category sum = Dövriyyə. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 CLI-23 connector `0.3.1` second-pass):** No new Scaffold ✅. CLI-23 stays **API**/External residual (`crc_bad` hold/no auto-send + Uyğunsuz; OnHeld GATE/FAILED; waiting_approval i18n; module-map/ADR/lis README — analyzer UAT still open — not Scaffold ✅). AC-CLI-LAB stays ✅ ops-only. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image + agent rebuild. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 CLI-23 connector `0.3.1` fixes C1–C9/B2/B5–B7/B9/B10):** No new Scaffold ✅. CLI-23 stays **API**/External residual (agent Mythic control/CRC + `crc_bad` no-ACK; register/`me`/approve/reject; codeMap match+partial + POST code-maps + Kod təyin et rematch; B7 source/idempotency; MarkReviewedKind; attention tray; admin approve modal listeners/sendMode + fingerprint — `UAT-APP-V0.3.1.md` + analyzer UAT still open — not Scaffold ✅). AC-CLI-LAB stays ✅ ops-only. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs migrate `20261203120000` + clinic image + agent rebuild. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 CLI-29/17/68 home Owner KPI + status split + second-pass):** No new Scaffold ✅. AC-CLI-OPS / home stay prior (SHIPPED deepen / CLI-68 SCREEN). Home: Owner KPI merges money+signals; procedure status 3-col (package/extra) without bars; drop 1455 tile + visits panel; TOP-20 by type; `byStatusSplit` + unit `procedure-status-split.spec.ts`; UAT home belts. **Second-pass:** module-map `/`; embedded Owner KPI hides duplicate capacity card (signal keeps link); signal cells link extra-tickets/nurse/labs/load; UI-board CLI-68; az hint. No field UAT lift. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 CLI-57 stay-grid block order):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. StayDayGrid sorts by package `procedureOrder` (left-menu blocks) with dashed separators between blocks; extras after package; within block first-mark order; `StayPlanMark.packageQuotaCode`; unit `stay-plan-row-order.spec.ts`; ADR assign-modal + UAT §6c. No field UAT — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 ops UI polish + home exclusivity + second-pass):** No new Scaffold ✅. AC-CLI-LAB / AC-CLI-OPS / AC-CLI-MD / AC-CLI-SAN stay prior ✅ (ops deepen only; no new AuthZ/negative path → not reopened Scaffold). AC-CLI-BONUS / country stay stay 🟡 SCREEN. CLI-12 nurse-sheets deepen (procedures column codes + hover names; Prosedur filter → visible list + Print selected; print icon; modal status via `receptionSheets.orderStatus`; day board `lang=`). Reports/home default range month-start→today (`defaultReportRangeBaku`); country stay from–to. CLI-38 roster cabin labels = name else code; preferred inject carries home; foreign home exclusion in slot scan/Approve. Units patients-by-country-nights / procedure-slot-scan / staff-duty-roster. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE nurse day sheets + reports range. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 CLI-57/58 pause + Sunday checkout honesty + second-pass):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Removed `priorOwn&&!todayOwn` Saxla floor (pause zeros streak; today legal); `isCheckoutMorningSoftEligible` gates ask + Place (Sunday/closed refuse); when ask impossible, noon-hold PROPOSED auto-released; outcome/toast horizon collapse; ADR + UAT-SMOKE §6b; units bath-calendar / checkout-morning / package-assign-outcome / toasts. No field UAT — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 evening CLI-57/58 checkout hold + pause rhythm + second-pass):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡 (PRD assign / stay-bath honesty deepen; leftover day-series miss keeps `orderId`/PROPOSED for checkout ask; Place pins `endsOn` with `pinStrict` on package **and** held extras; `cabin_sex` miss carries `orderId`; pause/gap after `lastKept` breaks streak; lane `addedAt` / grid `createdAt`; ask copy; UAT §6b/6c/§12). Negative path / AuthZ depth not expanded → not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 reception nurse-sheets board + second-pass):** No new Scaffold ✅. CLI-12 OpsUI SCREEN deepen (`/reception/nurse-sheets` day board + home cabin + checkbox print selected only with sessions + session modal; print header `homeCabinName`; `/print/reception-day?bundle=staff&ids=`). Unit `nurse-sheets-day.spec.ts` (ids parse only) — **not** AuthZ/field negative path → not Scaffold ✅. AC-CLI-LAB stays ✅ ops. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE «Reception nurse day sheets». `era-readiness-matrix` N/A.


**Closeout (2026-12-02 CLI-23 connector `0.4.0` operator update):** No new Scaffold ✅. CLI-23 stays **API**/External residual (`lis_connector_releases` + `system_config`; update check/download/report; pin/channel; agent banner/modal/swap/rollback — `UAT-UPDATE.md` field open; analyzer UAT still open — not Scaffold ✅). AC-CLI-LAB stays ✅ ops-only. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs migrate `20261202180000` + clinic image + agent rebuild. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 CLI-23 connector `0.3.0` §11.2/§11.4 polish):** No new Scaffold ✅. CLI-23 stays **API**/External residual (Analizlər room/modality + web columns; heartbeat `configVersion`→`last_heartbeat_json` Applied/Pending/Error; admin codeMap replace; TODO(verify) AUTO_PUBLISH + collect `print:false` — field analyzer UAT still open — not Scaffold ✅). AC-CLI-LAB stays ✅ ops-only. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs migrate `20261202170000` + clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 CLI-27 capacity second-pass):** No new Scaffold ✅. AC-CLI-CAP stays ✅ (`capacity-thresholds` + riskDriver guest-eq-only / block-without-criticalEq). Message honesty + hotel assert slots-first + SatAdmin Field preset. Does not reopen Scaffold. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs migrate `20261202120000` + clinic (+ hotel) image. UAT-SMOKE § Deny CAP. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 CLI-27 capacity tenant thresholds):** No new Scaffold ✅. AC-CLI-CAP stays ✅ (existing critical-block negative + `capacity-thresholds` mode-off/warn/block cases). Tenant warn/critical % + guest-eq mode default **off**; SatAdmin settings; executive honesty. Does not reopen Scaffold. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs migrate `20261202120000` + clinic image. UAT-SMOKE § Deny CAP. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 home `/` layout honesty + CLI-68 strip + second-pass):** No new Scaffold ✅. AC-CLI-OPS stays ✅ (SHIPPED deepen — live OPEN-episode labs/visits; LabOrder `openLabEpisodeOrNoneWhere`; period totals ex-CANCELLED; PENDING_PAY; overdue count/100+; money≠live legend). AC-CLI-KPI stays 🟡 (owner 6-KPI strip; LTV/XLSX deferred). Units `ops-home-metrics`. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 reports harden CLI-56/53/63 + second-pass):** No new Scaffold ✅. AC-CLI-BONUS / AC-CLI-REV / country stay 🟡 SCREEN. Hotel ISO→Baku YMD; fulfillment/doctor-fulfillment/doctor-lines + paid-punches care-doctor fallback; Saxla/place/open-attendance/diagnostics shared `resolveEpisodePrescriberId`. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 CLI-26 SA A check-in plan-fact):** No new Scaffold ✅. AC-CLI-OPS stays ✅ (existing negatives). Platform SA POST …/admin-plan-check-in (fact=plan; cabin required; live cabin assert; past end→complete; non-SA 403). Matrix green **A check-in**. Unit admin-plan-check-in. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 assign modal polish + stay/bath honesty + second-pass):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Remove `saxlaLineOrderHint` banner; assign params `omitDayBlock` + shared `stripAssignParamNoise` (cards/grid/tooltips); catalog locale over snapshot Cyrillic; StayDayGrid/load weekday short row; `maxStayGoalQty` hard only (soft ask via `remainingStayAdds`); soft checkout blocked on Sunday/closed (`isBakuSundayYmd`); Saxla `seatDaySeriesOrders` stamps `restYmds` + checkout day non-working for plan; ADR assign-modal + bath-rhythm. Units stay-seat-usage / cli57 / bath-calendar. No field UAT — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 CLI-57 locked card + stays active):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. `lanePlusDisabled` = stay free only (not `pkgLocked`); `laneMinusDisabled` peels unpaid or rem/draft above kept (not `pkgLocked` alone); first paid + confirm (`needsFirstPaidExtraConfirm`); units `package-assign-lane-trash`; ADR assign-modal + UAT §6c/§8. Second-pass: − after + on locked. No field UAT — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 CLI-34 omit dayBlock on guest procedure print):** No new Scaffold ✅. AC-CLI-PRINT stays ✅ (existing missing-source negative path). `/print/procedures` uses `formatPhysioFieldsPrint({ omitDayBlock: true })` so Qeyd never shows planner «2/3/5 gün». Ops/Saxla chips unchanged. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE Print forms. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 SA course procedure feed + Trace drill-down + second-pass):** No new Scaffold ✅. CLI-38 SHIPPED deepen: `GET /api/sanatorium/episodes/:id/procedure-journal` (platform SA) — package_assign/apply + roster_reseat + order lifecycle; Course history tab **Procedures** → row/History drill-down `ProcedureOrderTracePanel`; fact-only summaries; unit `episode-procedure-journal.spec.ts` (+ proof index). Negative: non-SA → 403 (`isPlatformSuperAdminUser`); tab hidden without SA. Does not reopen Scaffold (existing AC-CLI-MD/SAN negatives remain). AC-CLI-MD / AC-CLI-SAN stay ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §17. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 CLI-23 connector `0.3.0` Waves A–G + second-pass):** No new Scaffold ✅. CLI-23 stays **API**/External residual (A–G + B1 staff fallback on INVALID_BARCODE, queue badges, service LocalOverride, module-map device routes — field analyzer UAT still open — not Scaffold ✅). AC-CLI-LAB stays ✅ ops-only. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic migrate+image. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 CLI-23 connector `0.3.0` C5–C9/B4 deepen):** No new Scaffold ✅. CLI-23 stays **API**/External residual (agent OrderWorkflow 1–4, outbox worker + queue/audit, sendMode/config-cache, forced Giriş gate; clinic B4 pairing-code; B1–B3 prior — field analyzer UAT still open — not Scaffold ✅). AC-CLI-LAB stays ✅ ops-only. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image for B1–B4. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 CLI-23 connector `0.3.0` ERA login/pair/B1–B3):** No new Scaffold ✅. CLI-23 stays **API**/External residual (agent staff+machine eraapi, DPAPI secrets, Giriş/Pair, lab-orders list fetch; clinic B1 patientRef match + B2 enteredBy + B3 orgNo pair — not Scaffold ✅). AC-CLI-LAB stays ✅ ops-only. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image for B1–B3. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 CLI-23 connector `0.2.1` PIN/pause):** No new Scaffold ✅. CLI-23 stays **API**/External residual (Go app bcrypt `servicePin` + pause confirm/banner; field analyzer UAT still open — not Scaffold ✅). AC-CLI-LAB stays ✅ ops-only. Gate/Pilot unchanged. `clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-02 stay-seat no fake-40 / no qty sessionStorage + second-pass):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. `staySeatMax` 0 until load (`resolveStaySeatMax`); open wipes draft keys (no F5 zombie qty); soft checkout only if stay>0 and not overflow; one `canAddOneStaySeat` / `refuseNoStayRoom` (incl. **Əvəz et** select/submit clamp). Unit stay-seat-usage; ADR assign-modal + UAT §6/§6d; Sprint S-21. No field UAT — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging clinic image `2fb0b0f` (PR #503). `era-readiness-matrix` N/A.


**Closeout (2026-12-02 stay-seat checkout soft-slot sticky):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Soft checkout +1 only while occupied ≤ tail (`remainingStayAdds`); overflow draft must not keep `free=1` (Naftalan extras spam / stepper 17 + toast «ən çox 1»). Unit stay-seat-usage Naftalan-class; ADR assign-modal + UAT §6d. No field UAT — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.

