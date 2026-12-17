# Clinic — Sprint / Wave Index

**Canon:** [`ERA-Acceptance-Standard.md`](../../products/ERA-Acceptance-Standard.md)  
**Readiness:** [`Clinic-Product-Readiness-Matrix.md`](../Clinic-Product-Readiness-Matrix.md)  
**AC Matrix:** [`Clinic-Implementation-Matrix.md`](../Clinic-Implementation-Matrix.md)

Header honesty = **Product Readiness** rollup (not «all ✅»).  
Current rollup: Gate ✅ (scaffold only) · BE ✅ · UI 🟡 · Sell: do not claim GA — fiscal/HL7 STUB; pilot open  
2026-12-17: CLI-57 super-admin v3 window matches the production assign layout. AC-CLI-ASSIGN stays 🟡. CLI-57 stays SCREEN not SHOW. No new Scaffold ✅. Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged). `era-readiness-matrix` N/A.
2026-12-16: CLI-58 hard-series rhythm is the cohort (`rhythmGroup`, else every member of the series). AC-CLI-ASSIGN stays 🟡. No new Scaffold ✅. Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged). `era-readiness-matrix` N/A.
2026-12-16: CLI-57 super-admin assign v3 (stored paid-placement settings, in-place session params, preview/commit, window beside +). AC-CLI-ASSIGN stays 🟡. CLI-57 stays SCREEN not SHOW. No new Scaffold ✅. Rollup, Gate, Pilot, and `clinic.yaml` unchanged. `era-readiness-matrix` N/A.
2026-12-16: CLI-57 quota recalc keeps transferred bath/paraffin units off the source line. AC-CLI-ASSIGN stays 🟡. No new Scaffold ✅. Rollup, Gate, Pilot, and `clinic.yaml` unchanged.
2026-12-14: CLI-23 review (bind by listener name, port and ACK stay local, template only on a new device, fully unrecognised sample stays on Uyğunsuz). Stays 🟡 External residual — not Scaffold ✅. Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged). `era-readiness-matrix` N/A.
2026-12-14: Stay room readers use `ClinicalEpisode.roomNumber` (visit copy only with no episode). CLI-63 / CLI-64 stay SCREEN. AC-CLI-ASSIGN-LEDGER / AC-CLI-REV stay 🟡. No new Scaffold ✅. Rollup, Gate, Pilot, and `clinic.yaml` unchanged.
2026-12-14: CLI-23 connector `0.5.2` (device types, dry-run backfill, per-code map, shared sample card). Stays 🟡 External residual — not Scaffold ✅. Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged). Release workflow not dispatched. `era-readiness-matrix` N/A.
2026-12-14: CLI-47 / CLI-SVC-CONS-01 service consumables stay API/SCREEN, not SHIPPED and not Scaffold ✅. S-7 stays [~]. Rollup stays 🟡 (worst of UI, Demo, Pilot). Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged). `era-readiness-matrix` N/A.
2026-12-14: CLI-57 substitute daily cap follows the target SKU's native package block (course snapshot). Several memberships: predecessor block when the SKU is in it, otherwise the first `blockCode` ascending. AC-CLI-ASSIGN stays 🟡. Rollup, Gate, Pilot, and `clinic.yaml` unchanged.
2026-12-14: CLI-57 chief-doctor contraindication override (`api:contraindication.override` on seeded `CHIEF_DOCTOR` and `CLINIC_ADMIN`; one reason per save; audit on `SatelliteAuditLog`; no new table). AC-CLI-ASSIGN stays 🟡. Rollup, Gate, Pilot, and `clinic.yaml` unchanged.
2026-12-14: CLI-57 clinical safety (contraindications, inactive catalog, site/physio validation, error i18n, line cap, refused past start, catalog extra price). **2026-12-15 hotfix:** an apply mode sent with fewer than two sites is ignored (normalized to `null`), not refused. No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged).
2026-12-14: in-house lab/imaging extras are not night-closed while the episode is OPEN. Checkout writes `CLOSED_UNPAID`. No new Scaffold ✅. Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged).
2026-12-13: `/admin/settings` is seven chips. `?chip=working-hours` opens procedures. Actor cells name the chip. No new Scaffold ✅. Rollup stays 🟡 (worst of UI, Demo, Pilot). Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged).
2026-12-12: On-demand pixel diffs cover clinic key screens (`npm run test:ui:pixel`). No new Scaffold ✅. No new screen. Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged).
2026-12-12: UI geometry smoke checks clinic key forms (`npm run test:ui:geometry`). No new Scaffold ✅. No new screen. Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged).
2026-12-11: CLI-70 group-hold panel is on `/admin/settings` (procedures chip). `/sanatorium/resources/load` keeps the hatch only. AC-CLI-GROUP-HOLD stays 🟡. Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged).
2026-12-10: page column is chrome only. Title and body share the header inset. The resource matrix stays SCREEN. No new Scaffold ✅. Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged).
2026-12-10: CLI-23 agent `0.5.0` (server dictionary, Bağlanıb, Mindray BS-240Pro label). Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged). Release workflow not dispatched.
2026-12-10: CLI-70 group hold is SCREEN. Token fields on the panel do not change the rollup. AC-CLI-GROUP-HOLD stays 🟡 (no PRD sentence). Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged).
2026-12-10: production POS calls use only `POS_BRIDGE_SECRET`. No new Scaffold ✅. Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged).
2026-12-07: CLI-26 matrix drag returns a slot reason (guest window separate from procedure rule). Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged).
2026-12-07: CLI-23 saved lab-result correction (Düzəlt / board MANUAL write `LabResult`, flag recomputed). Rollup, Gate, Pilot, and `clinic.yaml` unchanged.  
2026-12-07: CLI-23 agent `0.4.8` sleep/wake TCP. Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged).
2026-12-07: CLI-23 agent `0.4.8` sleep/wake TCP, plus manual entry, change-ID, short id, Finecare MLLP ACK, and unmatched assign. Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged).
2026-12-06: CLI-23 resolve throttle enforced (`ThrottlerGuard`). Rollup, Gate, Pilot, and `clinic.yaml` unchanged.

**CLI-23 saved lab-result correction (2026-12-07):** API/SCREEN deepen. COMPLETED/PUBLISHED edit and board MANUAL save persist `LabResult` (publication kept; CRITICAL recomputed from catalog norms) plus a DISTRIBUTED raw audit version. Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched (sell claim unchanged). Field UAT open. `era-readiness-matrix` N/A.
2026-12-07: CLI-57 Saxla partial seat + form slot guard (PR #18). Rollup, Gate, Pilot, and `clinic.yaml` unchanged (sell claim unchanged).
**CLI-57 Saxla partial seat + form slot guard (2026-12-07, PR #18 `cc5aeab`):** SCREEN deepen. Open parameters form blocks +, Hamısı, Əvəz et, and catalog +; form cancel clears only that slot. Seated rows stay on a later seating error (`unplaced`, 200); 409 only when nothing seated; failure audit before the 409 body. Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.

**CLI-23 agent 0.5.0 (2026-12-10):** Server analyte dictionary and device code maps from `GET /api/lis/v1/config`, closed-order queue label **Bağlanıb**, chemistry analyzer label **Mindray BS-240Pro** (`docs/UAT-APP-V0.5.0.md`, `apps/era-lab-connector/CHANGELOG.md`). Stays 🟡 External residual — not Scaffold ✅. Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Release workflow not dispatched. `era-readiness-matrix` N/A.

**CLI-23 sample card + column sort (2026-12-07):** Later analytes of one sample stay on the order that already has `labOrderIdHint`; unordered board cards are one per sample key; Incoming / Uyğunsuz / Queue sort persists locally. Stays 🟡 External residual — not Scaffold ✅ (no PRD AC sentence). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. `era-readiness-matrix` N/A.

**CLI-23 agent 0.4.8 sleep/wake (2026-12-07):** Same-IP session replace, keepalive, ACK only after the local queue, resend dedupe. Stays 🟡 External residual — not Scaffold ✅ (no PRD AC sentence; field UAT open). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Windows exe not built here. `era-readiness-matrix` N/A.

**CLI-23 agent 0.4.8 manual / ACK / assign (2026-12-07):** Manual result entry, change-ID, short analyzer id, Finecare ACK mirror, Uyğunsuz Enter ID for packet and outbox (`release-notes/0.4.8.md`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched (sell claim unchanged). Field UAT open. Windows exe not built here. `era-readiness-matrix` N/A.

**CLI-23 instrument clock (2026-12-10):** Analyzer time more than 24h from connector receipt is stored as the receipt time; the analyzer time stays in `rawFrame` (`docs/adr/clinic/lis-instrument-clock.md`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Not in the nightly connector rollout. `era-readiness-matrix` N/A.

**CLI-23 LIS v0.4.7 (2026-12-06):** Ordered lab panels, server panel counts, Hamısını göndər, independent scroll, PIN tech mode, Uyğunsuz operator-only (`UAT-APP-V0.4.7.md`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched (sell claim unchanged). Field UAT open. Windows exe not built here. `era-readiness-matrix` N/A.

**CLI-23 LIS v0.4.5 second-pass (2026-12-06):** Path picker/dirty + About/Audit/Port/event-log + toolbar (`UAT-APP-V0.4.5.md`). Does not change the rollup. Live Mindray LYMPH# proof still open. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image + agent rebuild together. `era-readiness-matrix` N/A.

**CLI-23 LIS v0.4.5 UI polish (2026-12-06):** Agent `0.4.5` shell/settings/tabs/quit + clinic board unique testCount/device fallback (`UAT-APP-V0.4.5.md`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image + agent rebuild. `era-readiness-matrix` N/A.

**CLI-23 agent send-mode SoR (2026-12-05):** API/SCREEN deepen (server policy SoR; local tighten-only; mismatch warn; CAPTURE Texnik-only). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs agent rebuild. `era-readiness-matrix` N/A.

**CLI-26 matrix cabin-rest + name sort + CLI-23 LIS list-shell + second-pass (2026-12-05):** SHIPPED/SCREEN deepen only (`cabinRest` paint; rows by name; `/lis/*` list-shell; connectors dead-tab + labels draft clear). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §4. `era-readiness-matrix` N/A.

**CLI-23 LIS v0.4.2…0.4.4 (2026-12-05):** Agent `0.4.4` shell/dialogs/CSV/diagnostics + 0.4.3 quit/URL/checkout-grace (`UAT-APP-V0.4.4.md`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs migrate `20261205120000_*` + `20261205180000_*` + clinic image + agent rebuild. `era-readiness-matrix` N/A.

**CLI-23 LIS v0.4.1 UX + versions (2026-12-05):** Agent `0.4.1` + clinic buffer versions/policy/Düzəlt-buffer + web LIS polish (`UAT-APP-V0.4.1.md`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs migrate `20261205120000_*` + clinic image + agent rebuild. `era-readiness-matrix` N/A.

**Ship closeout PR #517 (2026-12-05):** Staging clinic `add8efee71` (`clinic:dev-add8efe`). CLI-57/58 leftover PROPOSED park + CLI-23 register `session.sub` — SCREEN/API deepen only; **no** Scaffold ✅ / SHOW / Pilot / `clinic.yaml` flip. `era-readiness-matrix` N/A.

**CLI-57/58 day-series leftover PROPOSED park (2026-12-05):** SCREEN deepen (create on checkout; park unpinned leftovers; `occupancyExcludeIds`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `add8efee71` (PR #517). `era-readiness-matrix` N/A.

**CLI-23 connector self-register `session.sub` (2026-12-05):** API/SCREEN deepen (Nest `session.sub` for `createdByUserId`; agent clears fake PENDING). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `add8efee71` (PR #517). `era-readiness-matrix` N/A.

**CLI-23 agent 0.4.0 rebuild (2026-12-05):** Connector OpsUI build fix (`listenersInService` i18n + SaveSettings `errors` null-safe; verify-exe 0.4.0). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Local `bin/era-lab-connector.exe` refreshed. `era-readiness-matrix` N/A.

**Ship closeout PR #516 (2026-12-05):** Staging clinic `c3632ce0d8`. CLI-12/23 lab-orders Open → workflow modal restore — SHIPPED/SCREEN deepen only; **no** Scaffold ✅ / SHOW / Pilot / `clinic.yaml` flip. `era-readiness-matrix` N/A.

**CLI-12/23 lab-orders workflow restore (2026-12-05):** `/lab-orders?lane=lab|diagnostic` Open/Eye/create → `LabOrderWorkflowModal` again (manual/Word → `LabResult`/BL). `/lis/patient-board` stays LIS buffer on own nav (still deep-linkable via `patientRefCode`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `c3632ce0d8` (PR #516). `era-readiness-matrix` N/A.

**Ship closeout PR #515 (2026-12-05):** Staging clinic `b4c41c3786`. CLI-26 SA past-attend / A NO_SHOW / A Restore SHIPPED deepen + CLI-23 `patientRefCode` + `/lis/panel-templates` nav SCREEN deepen — **no** Scaffold ✅ / SHOW / Pilot / `clinic.yaml` flip. `era-readiness-matrix` N/A.

**CLI-23 patientRefCode deep-link + LIS nav reorder (2026-12-05):** API/SCREEN deepen only. `/lis/patient-board` keeps the same surface and `patientRefCode` deep-link (no referral redirect collision on satellite middleware); LIS nav places **Lab pasiyent lövhəsi** under Diaqnostika with **Panel şablonları** (`/lis/panel-templates`) immediately after it. **Superseded for open path:** lab-orders lanes open workflow modal again (see restore note above). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `b4c41c3786` (PR #515). `era-readiness-matrix` N/A.

**CLI-26/62 SA past attend + Ozon OPEN (2026-12-05):** SHIPPED/SCREEN deepen (`admin-past-attend` WAS/WAS_NOT; nurse Late+list+matrix; SA autocomplete; ozone → openAttendance + convert script). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `b4c41c3786` (PR #515). Staging ozone already had 0 movable FIXED rows. `era-readiness-matrix` N/A.

**CLI-26 SA matrix A NO_SHOW / A Restore + second-pass (2026-12-05):** SHIPPED deepen (admin-no-show + admin-restore; A-Pay stub; OPEN hide; empty room-event no wipe). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `b4c41c3786` (PR #515). `era-readiness-matrix` N/A.

**Ship closeout PR #514 (2026-12-04):** Staging clinic `bf55ec99`. CLI-26 night-sweep opt-in + hour — SHIPPED deepen only; **no** Scaffold ✅ / SHOW / Pilot / `clinic.yaml` flip. `era-readiness-matrix` N/A.

**CLI-26 night-sweep hour second-pass (2026-12-04):** SHIPPED deepen docs/UX (HTTP no hour filter; day-close i18n; hour editable while off). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `bf55ec99` (PR #514). `era-readiness-matrix` N/A.

**CLI-26 night-sweep hour (2026-12-04):** SHIPPED deepen (`noShowNightSweepHour` 0–23 default 0; Settings Cron hour; timer per-org HH:30). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `bf55ec99` (PR #514). UAT-SMOKE §12. `era-readiness-matrix` N/A.

**CLI-26 night-sweep opt-in second-pass (2026-12-04):** SHIPPED deepen docs/actor sync. Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `bf55ec99` (PR #514). `era-readiness-matrix` N/A.

**CLI-26 night-sweep opt-in (2026-12-04):** SHIPPED deepen (`noShowNightSweepEnabled` default off; Settings Cron panel; 00:30/HTTP gated). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `bf55ec99` (PR #514). UAT-SMOKE §12. `era-readiness-matrix` N/A.

**Ship closeout PR #513 (2026-12-04):** Staging clinic `9bc3dcd`. CLI-57 card + soft `maxEditableStayGoalQty` — SCREEN deepen only; **no** Scaffold ✅ / SHOW / Pilot / `clinic.yaml` flip. `era-readiness-matrix` N/A.

**CLI-57 card + soft goal second-pass (2026-12-04):** SCREEN deepen docs sync (UI-short / UI-board / AC). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `9bc3dcd` (PR #513). `era-readiness-matrix` N/A.

**CLI-57 card + soft goal (2026-12-04):** SCREEN deepen (`maxEditableStayGoalQty` for package `+`; hard `maxStayGoalQty` soft-free; bath/paraffin = physio; anti-sticky `remainingStayAdds`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Staging `9bc3dcd` (PR #513). UAT-SMOKE §6d. `era-readiness-matrix` N/A.

**Ship closeout PR #512 (2026-12-04):** Staging clinic `54bae419`. CLI-23 MAIN `/lis/patient-board` + CLI-26 day-close/00:30 + CLI-53/57 bonus/checkout/`transfer-return` — deepen only; **no** Scaffold ✅ / SHOW / Pilot / `clinic.yaml` flip. `era-readiness-matrix` N/A.

**LIS MAIN patient board + ops UX (2026-12-04):** CLI-23 API/SCREEN deepen (`/lis/patient-board` + board list/detail APIs + ordered-service panels + MANUAL edit; connectors/code-map). Lab-orders open later restored to workflow modal. Field UAT (`UAT-APP-V0.4.md`) still open — not Scaffold ✅ / not SHOW. Rollup unchanged. Staging `54bae419` (PR #512). `era-readiness-matrix` N/A.

**CLI-26 second-pass 00:30/day-close/locale (2026-12-04):** SHIPPED deepen (SA allowlist; both dryRun; load locale; Latin type fallback). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Staging clinic `54bae419` (PR #512). `era-readiness-matrix` N/A.

**CLI-26 no-show 00:30 + SA day-close + matrix locale (2026-12-04):** SHIPPED deepen (`resolveNoShowSweepYmd` / 00:30 Asia/Baku yesterday; SA day-close; `calendar?locale=`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image (+ orch pool for SHARED cron). UAT-SMOKE §4/§12. `era-readiness-matrix` N/A.

**CLOSED_UNPAID night close (2026-12-10):** CLI-17/CLI-26 deepen. Past unpaid paid-extras close without freeing the resource bar. Package lines stay on the existing NO_SHOW sweep. Owner cash figure no longer includes non-cash statuses; awaiting-payment is future/today only. Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.

**CLI-26 matrix bar after stay close (2026-12-04):** SHIPPED deepen (`resourceMatrixSlotGone`; keep room on close). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §12. `era-readiness-matrix` N/A.

**CLI-53/57 second-pass (2026-12-04):** SCREEN deepen (`stayFull` soft-success for `same_day`/`day_full`; by-doctor lab/diag; en/ru Yekun). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §6b + by-doctor lab/diag. `era-readiness-matrix` N/A.

**CLI-53/57 paid-extras bonus + checkout same_day ask (2026-12-04):** SCREEN deepen (bonus paid extras only = Yekun; category AZN footers; procedures lab/diag sections; Saxla ask on `same_day`/`day_full`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §6b + bonus Yekun. `era-readiness-matrix` N/A.

**CLI-17/29/68/53 Owner KPI + bonus money honesty (2026-12-04 + second-pass):** SHIPPED/SCREEN deepen (hero=paidAt cash; completed/pending; KPI aggregates+skeleton; bonus COMPLETED×rates + reconcile ≠ procedure Yekun; module-map sync). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. UAT-SMOKE home 3 AZN + bonus. `era-readiness-matrix` N/A.
**LIS connector `0.4.0` / clinic LIS v0.4 second-pass (2026-12-04):** CLI-23 API/SCREEN deepen (staff raw-results `valueRaw` mapper; board `normalizePatientRefLookup`; ADR/module-map; no hardcoded clinic URL). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image + agent rebuild. `era-readiness-matrix` N/A.
**LIS connector `0.4.0` / clinic LIS v0.4 (2026-12-03):** CLI-23 API/SCREEN deepen (`LabRawResult` buffer + distributor; raw-results; glossary/decimals; `/lis/*`; labelCode; migrator/runbook; agent 0.4.0; `UAT-APP-V0.4.md`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs migrate `20261204*` + clinic image + agent rebuild + cron hooks. `era-readiness-matrix` N/A.
**CLI-30/38 SOFT staff least-load + bath reseat (2026-12-03 + second-pass):** SHIPPED deepen (SOFT least procedure-type load then overlap; 4-chamber full pool; droplet baths 2026-12-04…31 rebalanced; slot-scan `procedureTypeId` type-load). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image for new seating. UAT-SMOKE §16. `era-readiness-matrix` N/A.
**CLI-29/17/68 Owner KPI home layout + second-pass (2026-12-03):** SHIPPED/SCREEN deepen (executive status×paket×əlavə on 3 cards; visits→İndi; Tez keçidlər 4-up; no wide period status table; module-map/UI-board). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**CLI-26 stay-close NO_SHOW + second-pass (2026-12-03):** SHIPPED deepen (FIXED past/today → `NO_SHOW`; OPEN + future/drafts → `CANCELLED`; snapshot today≠future; UAT §12). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. Droplet sweep/pool residual ops-only. `era-readiness-matrix` N/A.
**LIS connector `0.3.2` thin tails / field-prep (2026-12-03):** CLI-23 API/SCREEN deepen (UNRELEASED reassign; cron `lis-unmatched-archive`; unmatched event history; Assign-code UX; `UAT-APP-V0.3.2.md`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs migrate + clinic image + agent rebuild + cron hooks. `era-readiness-matrix` N/A.
**LIS connector `0.3.2` second-pass (2026-12-03):** CLI-23 API/SCREEN deepen (entity-matrix rights; hotel settle→fulfill; code-map rematch; unmatched items/byDevice/badge; AssignID `unitConverted`/Digər UI). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image + agent rebuild. `era-readiness-matrix` N/A.
**LIS connector `0.3.2` lab workflow (2026-12-03):** CLI-23 API/SCREEN deepen (`LabDeviceResult` + release policy + fulfill-from-storage; unmatched sync; agent Uyğunsuz/Button; `/lab-orders/unreleased`+`/unmatched`; `UAT-APP-V0.3.2.md`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs migrate `20261203140000`+`150000` + clinic image + agent rebuild. `era-readiness-matrix` N/A.
**LIS connector `0.3.1` second-pass (2026-12-03):** CLI-23 API/SCREEN deepen (`crc_bad` hold/no auto-send; attention GATE/FAILED; docs sync). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image + agent rebuild. `era-readiness-matrix` N/A.
**LIS connector `0.3.1` fixes (2026-12-03):** CLI-23 API/SCREEN deepen (C1–C9 + B2/B5–B7/B9/B10; register/approve; codeMap/partial; CRC; `UAT-APP-V0.3.1.md`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs migrate `20261203120000` + clinic image + agent rebuild. `era-readiness-matrix` N/A.
**CLI-29/17/68 home Owner KPI + status split (2026-12-03 + second-pass):** Home deepen (Owner KPI merge; procedure status 3-col; TOP-20; no 1455; module-map + capacity anti-dupe + signal links). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**CLI-57 stay-grid block order (2026-12-03 + second-pass):** SCREEN deepen (StayDayGrid by package `procedureOrder` + dashed separators; extras after). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**Ops UI polish + home exclusivity (2026-12-03 + second-pass):** CLI-12/38/reports SCREEN deepen (month→today report defaults; country stay from–to; nurse-sheets procedures codes + `lang=` / filter / print icon / status; roster cabin names; preferred inject + foreign home exclusion). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**CLI-57/58 pause + Sunday checkout honesty (2026-12-03 + second-pass):** SCREEN deepen (removed today-skip floor after pause; soft checkout refuse Sunday/closed + auto-release noon-hold; outcome/toast collapse). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**CLI-57/58 checkout hold + pause rhythm (2026-12-02 evening + second-pass):** SCREEN deepen (day-series `orderId`/PROPOSED hold; package+held-extras Place pins `endsOn`; gap breaks streak; lane/grid order; ask/UAT copy). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**Home `/` layout honesty + CLI-68 strip (2026-12-02) + second-pass:** CLI-29 SHIPPED deepen (incl. LabOrder `episode` scope) + CLI-17 money honesty + CLI-68 SCREEN (6-KPI strip; LTV/XLSX deferred). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**Reports harden ISO nights + care-doctor fallback (2026-12-02) + second-pass:** CLI-56/53/63 SCREEN deepen (fulfillment/lines/paid-punches + shared stamp). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**LIS connector `0.4.0` operator update (2026-12-02):** CLI-23 API/SCREEN deepen (releases + check/download/report; pin/channel; agent banner/modal/swap/rollback; `UAT-UPDATE.md`). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs migrate `20261202180000` + clinic image + agent rebuild. `era-readiness-matrix` N/A.
**LIS connector `0.3.0` §11.2/§11.4 polish (2026-12-02):** CLI-23 API/SCREEN deepen (Analizlər room/modality + columns; heartbeat apply status; codeMap CRUD; TODO(verify)). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs migrate `20261202170000` + clinic image. `era-readiness-matrix` N/A.
**CLI-27 capacity second-pass (2026-12-02):** riskDriver honesty + Field preset + hotel assert slots-first. Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs migrate `20261202120000` + clinic (+ hotel) image. `era-readiness-matrix` N/A.
**CLI-27 capacity tenant thresholds (2026-12-02):** SatAdmin knobs + guest-eq mode default off + executive remaining%/bookingAllowed. Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs migrate `20261202120000` + clinic image. `era-readiness-matrix` N/A.
**Prod harden + LIS client-safe build (2026-12-01):** login/care-team/episodes/billing degrade paths + LIS admin Field/build fixes. Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**SA A check-in plan-fact (2026-12-02):** CLI-26 SHIPPED deepen (resources modal green A check-in; fact=plan; SA only). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**Assign modal polish + stay/bath honesty (2026-12-02 + second-pass):** CLI-57 SCREEN deepen (no №1 hint jump; omit «N gün» cards/grid/tooltips; locale catalog names; weekday row; hard stay goal; Saxla `restYmds` + no checkout plant; ADR sync). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**Guest procedure print omit dayBlock (2026-12-02):** CLI-34 SHIPPED deepen (`/print/procedures` Qeyd without planner «N gün»). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**SA course procedure feed + Trace drill-down (2026-12-02 + second-pass):** CLI-38 SHIPPED deepen (`GET …/episodes/:id/procedure-journal`; Course history tab Procedures → row/History Trace; fact-only summaries; SuperAdmin Y). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**LIS connector `0.3.0` Waves A–G + second-pass (2026-12-02):** CLI-23 API/SCREEN deepen (ERA list, autopipeline, §11.2 SoR, Lab/Queue/Audit; + B1 staff fallback, queue badges, LocalOverride, module-map device routes). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic migrate+image. `era-readiness-matrix` N/A.

**LIS connector `0.3.0` C5–C9/B4 (2026-12-02):** CLI-23 API/SCREEN deepen (OrderWorkflow, outbox queue/audit, sendMode, config-cache, B4 pairing-code). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**SA procedure journal + home-pair-first Approve (2026-12-01 + second-pass):** CLI-38 SHIPPED deepen (`GET /api/procedures/:id/trace`; History on matrix + Plan + nurse info; home-pair-first; `roster_reseat` with Approve/Saxla actor; SuperAdmin Y). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
**Nurse roster Approve miss + in-pass cabin (2026-12-01 + second-pass):** CLI-38 SHIPPED deepen (in-pass reseat; miss toast/audit; dual-post warnings; override home in lists; matrix staff hint + check-in confirm). Does not change the rollup. Gate/Pilot/edition/`clinic.yaml` untouched. Needs clinic image. `era-readiness-matrix` N/A.
