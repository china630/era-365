**Closeout (2026-11-27 check-in cabin atomic + busy UX second-pass):** No new Scaffold ✅. CODE `/check-in` busy toast; Nest unwrap; non-busy toast honesty; `handleRouteError` imports on attendance controllers; tablet unwrap. AC-CLI-OPS ✅ SHIPPED deepen (`check-in-busy-ui` + `resource-busy-message`); AC-CLI-OPEN-ATTEND 🟡. No field UAT §11b — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging clinic image `b1cbba14` (PR #483). Nurse APK is not rebuilt.


**Closeout (2026-11-27 check-in cabin atomic + busy UX):** No new Scaffold ✅. Assert cabin free before `actual_*`; `RESOURCE_BUSY` details (guest/end); residue clear; nurse/matrix/tablet i18n busy; FIXED no fallthrough. AC-CLI-OPS ✅ SHIPPED deepen; AC-CLI-OPEN-ATTEND 🟡. Unit `resource-busy-message`. Droplet residue repair applied (70→0). No field UAT §11b — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging clinic image `b1cbba14` (PR #483). Nurse APK is not rebuilt.


**Closeout (2026-11-26 plan vs actual second-pass):** No new Scaffold ✅. AC-CLI-OPEN-ATTEND stays 🟡. Auto-complete prefers `actualEndsAt`; `/print/nurse-day` uses `boardOccupancyDisplay`; OPEN planned cabin only if free now else next matching. AC-CLI-OPS ✅ SHIPPED deepen (print clock) — does not reopen Scaffold. No field UAT §11b — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-26 plan vs actual occupancy + Nest admin frame):** No new Scaffold ✅. AC-CLI-OPEN-ATTEND stays 🟡 (out of BE). `actualStartsAt`/`actualEndsAt`; plan clock immutable; plan cabin/STAFF kept on check-in; nurse/tablet `boardOccupancyDisplay`; unit `board-display-time` + open-attendance; `withClinicHttp`→`runWithNestHttp`. AC-CLI-OPS stays ✅ (SHIPPED deepen only). No field UAT §11b — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging clinic image is `b0396cabe4` (migrate `20261126150000_procedure_actual_occupancy` ships with it). Nurse APK is not rebuilt.


**Closeout (2026-11-26 package-assign regime/paid UI):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Regime fingerprint empty-physio collapse; Cancel clears draft (`…:v2:` + legacy wipe); paid amber badge + one ±; stay done=ring; modal legend sync; paid extras API shape for client fingerprint; lane match via `regimeOf`; repair unpaid `SCHEDULED`→`PENDING_PAY`; units `cli57-package-assign` + `stay-plan-mark-tone`. No field UAT — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging image is `d15da5f`. UAT-SMOKE §6b/§6c.


**Closeout (2026-11-26 Baku stay nights):** No new Scaffold ✅. `nightsBetween` counts Baku civil nights. AC rows stay as they are. `clinic.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-11-26 ModalShell hug + Group modal):** No new Scaffold ✅. AC-CLI-WALKIN-PARTY / AC-CLI-COURSE-NOROOM stay 🟡. Kit `ModalShell` overlay `items-center`; shared `WalkInPartyWorkspace`; New course→Group opens create/detail modal (no `router.push`). Field UAT §11a/§11c open — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging image is `d15da5f` (kit and clinic).


**Closeout (2026-11-26 walk-in HttpException + RBAC catalog v4):** No new Scaffold ✅. AC-CLI-WALKIN-PARTY and AC-CLI-RBAC stay 🟡 (out of BE rollup). Walk-in Nest `fail()` rethrows `HttpException`; `handleRouteError` preserves Nest body; unit `cli-ops-negative` Nest-mask case; `expandClinicCatalog` + catalog v4 for `screen:sanatorium`→`episodes.read`; admin save expands. Still no field UAT §11a — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging image is `d15da5f`. Role ensure/relogin still needed for catalog v4.


**Closeout (2026-11-26 kit handlers on dev):** No new Scaffold ✅. AC-CLI-SAN-PAX stays 🟡. `writeFrom` is in the kit. Staging image is `d15da5f`. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-25 clinic Sync headers):** No new Scaffold ✅. AC-CLI-SAN-PAX stays 🟡. Stay reconcile unit plan is unchanged. The droplet job still fails closed without `publicBaseUrl`. Clinic image `dev-c32960d` can store that URL when Sync succeeds. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-25 MED AuthZ/nav second-pass):** No new Scaffold ✅. AC-CLI-MED-* stay 🟡 out of BE rollup. Admin API map + public telehealth + page permissions + unit `clinic-permissions` MED-P1 routes. Field UAT still open. Gate/Pilot/edition unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-25 clinic medical full wave):** No new Scaffold ✅ for MED notes/doctor desk/booking/inpatient/portal/ITS/forms/diets/waitlist — SCREEN foundations + unit `notes-required` only; field UAT open. AC rollup stays 🟡 where new. Gate/Pilot/edition unchanged. Needs migrate + nest/image.


**Closeout (2026-11-25 CLI-69 courses without room):** No new Scaffold ✅. AC-CLI-COURSE-NOROOM 🟡 (out of BE rollup). New course menu + ambulatory/staff + card Course end DatePicker; unit picker/hidePackage + input/course-window guards — no field UAT. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs migrate `20261125160000_course_without_room` + nest/image. UAT-SMOKE §11c.


**Closeout (2026-11-25 second-pass trash honesty):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. ADR D6 unpaid delete; locked+unpaid trash honesty; unit locked+unpaid case. No field UAT — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs nest/image. UAT-SMOKE §6b/§6c.



**Closeout (2026-11-25 FILL + unpaid trash):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. `MODAL_FULL_FILL` + unpaid lane trash (draft/pending → Saxla removals; unlocked package pendingCancel); unit `package-assign-lane-trash`. No field UAT — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs nest/image. UAT-SMOKE §6b/§6c.



**Closeout (2026-11-24 second-pass mark priority):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. `pickStayPlanMarkForDay` (done>paid>unpaid>package); UAT §6b `MODAL_FULL`; ADR holes Status + episode assign amendment. Unit mark-tone pick cases. No field UAT — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). UAT-SMOKE §6c/§6d.



**Closeout (2026-11-24 assign chrome A–D):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. `MODAL_FULL` hotel parity; stay+load flush (hideDayHeaders; legends below); heat cell `%`; four stay-mark tones (package / unpaid extra / paid extra / done) + unit `stay-plan-mark-tone`. No field UAT — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). UAT-SMOKE §6c/§6d.



**Closeout (2026-11-24 second-pass paid OPEN):** No new Scaffold ✅. AC-CLI-ASSIGN and AC-CLI-OPEN-ATTEND stay 🟡. Redispatched OPEN drops (no keepDespiteMiss); miss `schedulingMode: OPEN` → no checkout-morning ask; package Saxla also `STAY_QTY_EXCEEDED`; fill-all/leftover + ExtrasAssignModal i18n. Unit noon-hold OPEN case. No field UAT — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). UAT-SMOKE §6d.



**Closeout (2026-11-24 second-pass outcome/heat):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Outcome clear on open/close; miss focus uses code:regimeKey DOM id; extras prescribe/Pay/checkout-morning invalidate procedure-load cache; modal load fetch bust; peak-normalized heat fallback unit. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). UAT-SMOKE §6b/§6c.


**Closeout (2026-11-24 Saxla outcome + heat %):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. After partial Saxla, heat strip swaps to outcome panel (`placed/requested`, reason + tip; quota still returns); Show load restores heat. Heat cells `used/capacity` + level from fill % when capacity known. Unit `package-assign-outcome` + `procedure-load-matrix`. No field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). UAT-SMOKE §6b/§6c. Debt: heat-click, history, course-distribute, replace-price (ADR assign-modal).


**Closeout (2026-11-24 paid OPEN + stay qty):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. `listPaidExtras`/stay yellow require `paidAt`; OPEN miss drops (no checkout hold); Miqdar/Say/stepper + BE `STAY_QTY_EXCEEDED` / `staySeatMax`; ADR open-attendance amended; unit `stay-seat-cap-and-paid-extras`. Marina droplet repair (hold delete + false SCHEDULED→PENDING_PAY). No field UAT — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). UAT-SMOKE §6d.


**Closeout (2026-11-24 modal polish A–D):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. `MODAL_FULL_FILL` + tight overlay; locale-only card params; shared `stayWindowDays` + in-table month names + one H-scroll for stay+heat; dirty = draft/cut/masseur only (no false discard). Unit `package-assign-modal-polish`. No field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging `clinic:dev-52d76aa` (PR #461). UAT-SMOKE §6c.


**Closeout (2026-11-24 second-pass unified/XFER/load):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Refresh `bust`→`bypassCache`; empty-plan heat uses stay `dayColumns`; horizon fallback 21; OPS `procedure-load` anyOf RESOURCES∨EPISODES_READ + `opsApiRoutePermissions` / assertOps anyOf; unit ops map. Still no field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging `clinic:dev-fabb981` (PR #459); migration `20261124120000` applied. UAT-SMOKE §6c.


**Closeout (2026-11-24 unified stepper / XFER physio / load page):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. One card −/+ (package then extras); Paketdən/Əlavə display-only; Əvəz et + physio + assign with burnPool; XFER never procedureCode (fillAll + BE normalize); heat page `/sanatorium/resources/load` (21d default); stay+heat aligned; Edilib emerald. Unit xfer-normalize. No field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging `clinic:dev-fabb981` (PR #459); migration `20261124120000` applied. UAT-SMOKE §6c.


**Closeout (2026-11-25 closed-course Plan archive toggle):** No new Scaffold ✅. AC-CLI-PT stays ✅ (existing card negatives + unit `__tests__/closed-course-archive-filter.spec.ts` — OFF hides cancelled/no-show; ON excludes `package_assign_adjust`). Tenant `patientCardArchiveShowNonExecuted` default on; CLOSED Plan + procedures/studies/episode prints share the filter; status labels on Plan and print notes. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs migrate `20261125180000` + clinic image.


**Closeout (2026-11-24 second-pass holes queue / AuthZ / extras toast):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Dialog order start-hour → holes continue/fresh → Saxla (`pendingBathLayout` keeps fresh across start); holes modal `z-[400]`; ExtrasAssignModal maps `QUOTA_REMAINING`; `GET /api/sanatorium/procedure-load` accepts RESOURCES ∨ EPISODES_READ + OPS prefix; load cache keys `topN`. Still unit-only / no field negative path — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging `clinic:dev-fabb981` (PR #459); migration `20261124120000` applied. UAT-SMOKE §6c.


**Closeout (2026-11-24 package card / package-first / holes / load heat):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Card: goal ± + Paketdən circle + Əlavə (extra + blocked while package rem > 0); API `QUOTA_REMAINING` for any rem; pre-Saxla holes ask continue/`bathLayout:fresh`; `GET /api/sanatorium/procedure-load` TOP-10 heat on resources tab + assign modal (empty plan / under stay grid). Unit `extras-assign-quota` + `procedure-load-matrix` + bath fresh kept. No field negative path — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Staging `clinic:dev-fabb981` (PR #459); migration `20261124120000` applied. UAT-SMOKE §6c.


**Closeout (2026-11-23 goal+fact circle + foreign-day streak):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Package card: one goal stepper + gray fact circle; Saxla sync N↔F (anti-inflation); hard-series continue breaks on foreign cabin-day (`countYmds`); MODAL_FULL hotel parity; ADR clinic-bath-week-rhythm. Unit `__tests__/package-assign-goal.spec.ts` + bath-calendar Eldəniz foreign-break. No field negative path — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §6b.


**Closeout (2026-11-23 Saxla outcome edge Nina-class):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. ≤2 toasts: green `N × name` list + red `N × name — reason` list (SKU+reason collapsed); `isPackageAssignNoonHold` keeps `hitAttemptCap` out of Gediş; draft clear + `load` after partial success (extras fail after package OK); package card goal stepper + fact circle (Saxla N↔F anti-inflation); foreign-day streak break; Saxla 20s / place 12s. Unit `__tests__/package-assign-toasts-outcome.spec.ts` + `package-assign-goal.spec.ts` + bath-calendar Eldəniz foreign-break + noon-hold in miss-reason. No field negative path — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image. UAT-SMOKE §6b.


**Closeout (2026-11-23 Saxla list-toast second-pass):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Kit `EraToastProvider` `whiteSpace: pre-line` so multi-line SKU lists render; Product-Readiness short + UAT §18 + CLI-58 COVERAGE wording aligned to list toasts; truncate unit. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image.


**Closeout (2026-11-20 episode card journal + delete guards):** No new Scaffold ✅. AC-CLI-LAB / AC-CLI-PT stay ✅ (unit `episode-diagnosis-last.spec.ts` for `LAST_DIAGNOSIS`; package-apply miss toast + `package_apply` audit). Confirm before card deletes; last ICD blocked; episode journal `GET …/episodes/:id/journal`; `packageApplyMisses` + audit archive table (24 mo hot). Second-pass: unpaid diagnostic delete → episode audit; `READ_OF_WRITE` for sanatorium episodes GET; UAT-SMOKE ICD wording. No field UAT — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs migrate `20261120190000_episode_package_misses_audit_archive` + clinic image.


**Closeout (2026-11-20 seat budget second-pass):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. `hitAttemptCap` on day-series `missed`; budget/`no_slot` does not enter checkout-hold / `keepDespiteMiss` / `stayFull`; series `holdStayMiss`. Still unit-only — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image.


**Closeout (2026-11-20 seat time-budget + unpinned cap):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Horizon-aware unpinned attempt cap; Saxla 12s / place 8s `deadlineMs`; daySlots reuse; `hitAttemptCap` + `packageAssignMissBusy`; unit `__tests__/procedure-slot-scan.spec.ts` + miss-reason. No field negative path — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image (Phase A pin abort should ship with or before this).


**Closeout (2026-11-20 pin jump abort + Saxla draft):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Pin hunt day-invariant abort (`same_day`/`day_full`/`closed`), pin-clamped cabin jump, Saxla modal draft retain on network fail + `same_day` toast; second-pass: extras + checkoutMorning network catch, miss-reason unit for `same_day`; unit `__tests__/procedure-slot-scan.spec.ts` + `package-assign-miss-reason.spec.ts`. No field negative path — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image.


**Closeout (2026-11-20 stable hard-series rhythm):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Rhythm beats qty/stay end for any mode N+R; `previewScheduleRecalc` uses `continue` + `illegalHardSeriesBathYmds`; plan-card / slot move that breaks streak → 409 `SERIES_RHYTHM` (i18n en/az/ru `slotSeriesRhythm`); unit matrix in `__tests__/bath-calendar.spec.ts` (5/8-day stay × excess qty; mode-2/5); UAT-SMOKE §2a. No field negative path — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image.


**Closeout (2026-11-20 own-blank modals + restore):** No new Scaffold ✅. AC-CLI-LAB stays ✅. `decideBroughtInClearReopen` + `reopenBroughtInCancelledLabOrder`; create/package-assign/diagnostics-extras unify on `LAB_BROUGHT_IN_COVERS` (UI still accepts legacy `BROUGHT_IN_ACCEPTED`); unit `__tests__/brought-in-blank.spec.ts`. No new field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image.


**Closeout (2026-11-19 hard-series append streak):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Saxla same-SKU kept counts in `qty` with `continue` (no hole-fill); `illegalHardSeriesBathYmds` guards Saxla / `saveBathCalendar` / pin replan. Unit Irina-class in `__tests__/bath-calendar.spec.ts`; droplet repair script applied (PROPOSED need reseat). No field negative path — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Image `dev-046514e`.


**Closeout (2026-11-19 day-series second-pass):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Sibling paths `saveBathCalendar` + `previewScheduleRecalc` take series policy / stay end; Day series clinic-defaults strip restores Settings Baths fallbacks. Still unit-only for Galina path — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-18 day-series joint Saxla + admin constructor):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡 (out of BE rollup). Joint `seatDaySeriesOrders`, fact-replan / `nextLegalSeriesDay` (unit in `__tests__/bath-calendar.spec.ts`), series `modeCode`/`weeklyCap`, Day series SatAdmin modal, Settings Baths chip removed. No field negative path for Galina-class pin miss. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs migrate `20261118120000_day_series_policy` + image deploy.


**Closeout (2026-11-17 excluded auto lab stays priced):** No new Scaffold ✅. AC-CLI-LAB stays ✅. The procedure-screen heal skips `includedInPackage=false`. `releaseExcludedAutoLabs` puts an unpaid zeroed order of that block back on the extra-ticket desk at list price. No new negative spec. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-17 CHECKIN step on arrival):** No new Scaffold ✅. AC-CLI-LAB stays ✅. `ensureEpisodeAndProgram` and the stay-date/package update run `applyPackageAutoBlocks` step `CHECKIN` when the stay has a program code. `AFTER_CHECKUP` still does not instantiate the package on those events. No new negative spec. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-17 Saxla start hour and missing order):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. The start-hour dialog opens only when the stay has no live package or paid procedure. A successful package or extras save sets that flag before reload. Deleting every not-yet-done row and saving with nothing left asks again. A missing `procedureOrder` on seat, bath shift, seat-miss write, open pin, or seat restore is skipped (`procedure-order-missing`) and does not surface the Prisma update text. Unit path `__tests__/procedure-order-if-present.spec.ts` covers the P2025 detector only. No field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-16 ICD card delete query):** No new Scaffold ✅. AC-CLI-PT stays ✅ (existing card ICD negatives). `DiagnosisPanel` DELETE merges `id` into `apiBase` via `URLSearchParams` when `?episode=` is already present; failed deletes toast. Same-card complaint DELETE also toasts on failure. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs clinic image (droplet chunk overlay until then).


**Closeout (2026-11-16 infect paid auto block charge):** No new Scaffold ✅. AC-CLI-LAB stays ✅. `resolveEntitlementCharge` with explicit `inPackage=false` returns catalog list price and does not re-stamp (unit path in `entitlement-charge.spec.ts`). Lab create and intake omit `inPackage` when stamp is unknown so `awaiting_package` still returns 0. Droplet overlay + 40-order backfill; lasting fix needs clinic image. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-13 lab result correction):** No new Scaffold ✅. AC-CLI-LAB stays ✅. `POST /api/lab-orders/:id/results` accepts `COMPLETED` and `PUBLISHED` and keeps that status (`preservePublication`). `COLLECTED` still advances to `RESULT_READY`. `ORDERED` and `CANCELLED` stay 400. Negative path in `cli-lab-negative.spec.ts`. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-13 nurse tablet UI/PIN):** No new Scaffold ✅. Card guest name moves to the last full-width line; header shows battery % left of Çıxış; service PIN is set by the administrator (no hardcoded default); APK `versionCode` 4. No device negative suite. AC-CLI-OPS stays ✅ for the web board only. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-13 nurse tablet kiosk/OTA):** No new Scaffold ✅. Device-owner lock task hides status/navigation/caption bars (HyperOS three-dot caption), re-applies on resume/focus, sets `resizeableActivity=false` / no PiP / back-invoked off, and publishes APK `versionCode` 3 at `https://app.era-365.online/tablet-apps/nurse/`. Secret 5-tap + PIN exit unchanged. No device negative suite and no field UAT — tablet stays out of Scaffold ✅. AC-CLI-OPS stays ✅ for the web board only. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-11 nurse tablet):** No new Scaffold ✅. `apps/clinic-nurse-app` repeats CLI-26 `mine=1` columns and `POST /api/procedures/:id/check-in`. Column rules have a unit test. No device negative path and no field UAT, so the tablet stays out of Scaffold ✅. A later same-day pass keeps the cached session when `/api/auth/me` cannot be reached, tags the check-in outbox and the day snapshot with the staff login, and drops a card error once the row is checked in or completed. AC-CLI-OPS stays ✅ for the web board only. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-13 template codes):** GET `/api/internal/v1/program-template-codes` sits on the same service-token guest-care surface and returns current template codes for `organizationId`. AC-CLI-GUEST-CARE stays 🟡 out of Scaffold BE rollup. CLI-GUEST-CARE-01 stays API. Gate/Pilot/edition/`clinic.yaml` untouched. Not Scaffold ✅. Not SHIPPED.


**Closeout (2026-11-11 guest-care S2S):** AC-CLI-GUEST-CARE 🟡 out of Scaffold BE rollup. CLI-GUEST-CARE-01 API. Hotel Care proxy consumer; published+org-scoped; service-token negatives in `guest-care-auth.spec.ts`. Gate/Pilot/edition/`clinic.yaml` untouched. Not Scaffold ✅. Not SHIPPED.


**Closeout (2026-11-11 unpaid cheque copy):** No new Scaffold ✅. AC-CLI-LAB stays ✅. `LAB_UNPAID_EXISTS` is a 409 on lab create, diagnostics assign, and package assign. The three screens use the az/ru/en unpaid-cheque sentence. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-11 open lab cheques):** No new Scaffold ✅. AC-CLI-LAB stays ✅. The due desk lists an unpaid lab with no created-at window. Paid labs and procedures stay on today's window. An unpaid lab ordered on an earlier day stays in the due bucket. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-11 unpaid completed lab):** No new Scaffold ✅. AC-CLI-LAB stays ✅ (negative path: `LAB_UNPAID_EXISTS` still throws when confirmRepeat is set). A completed priced order with empty `settledAt` is not a free repeat. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy. Room 302 payment stamps moved onto the auto orders; duplicate ORDERED rows cancelled.

**Legend:** Scaffold ✅ / 🟡 / `[ ]` · Pilot-ready `[x]` / `[ ]` / ⏸  
**Scaffold ✅** only with PRD wording + negative path + no Critical residual + not field-intent.


**Closeout (2026-11-10 nurse staff bundle):** No new Scaffold ✅. CLI-26 stays SHIPPED. The day sheet splits the guest and the room. `bundle=staff` prints one sheet per assigned person and one sheet when nobody is assigned. No new negative suite. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-10 procedure card stepper):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Plus and minus stay on a done procedure card. Minus does not cancel completed sessions. The procedure modal does not list lab extras. Bath and paraffin replacement rejects a reason shorter than 7 characters. No new negative suite. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-10 lab journal groups):** No new Scaffold ✅. AC-CLI-LAB stays ✅. CLI-12 stays SHIPPED. The journal groups by patient, orders by name unless a column sort is on, and marks finished orders amber. The group doctor is the first care doctor, or the visit doctor when the course has none. No new negative path. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-10 lane gates):** No new Scaffold ✅. AC-CLI-EPISODE stays 🟡. CLI-55 stays SCREEN. `Tenant.laneGateJson` chooses which of anamnesis, complaints, and diagnoses a lane needs. Empty column is the Nafta default: procedures need all three; labs and visits need none. Both lab create paths and a paid visit use that lane. Procedure buttons follow the procedure lane, not a bare anamnesis flag. Care team stays on procedures only. Unit negative path in `__tests__/lane-gates.spec.ts`. No field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy and migration `20261110120000_lane_gate_json`.


**Closeout (2026-11-11 scarce series first):** No new Scaffold ✅. `placeConfirmedProcedures` orders an unpinned cabin batch by free cabin windows on the horizon before the existing slot scan. That count follows cabin capacity, lunch, and the procedure's morning or afternoon limit. The scan, rest gap, staff, and same-day rule are unchanged. No field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-10 package switch drops empty labs):** No new Scaffold ✅. `recalcProgramQuotas` cancels an empty lab for a quota code that left the package and deletes that balance. A lab with results stays on the chart without a quota line. A service of the new package keeps its order and its line. Auto-apply reloads quota lines after the recalc so a removed code is not stamped again. No field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-10 lab correction + one infect):** No new Scaffold ✅. Published `COMPLETED`/`PUBLISHED` results can be corrected by `api:lab_orders.write` without clearing `publishedAt`; audit action `correct`. Auto-paid infection biochemistry does not open a second order on the same episode when one already exists. Another episode may have its own. The correction form loads the saved result rows. No field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched.

