**Closeout (2026-11-10 paid punches):** No new Scaffold ✅. AC-CLI-BONUS and AC-CLI-REV stay 🟡. CLI-53 and CLI-63 stay SCREEN. `/reports/procedures` is fulfillment only. `/reports/paid-punches` lists punched paid procedures, labs, and diagnostics. The cashier picker is users already on a punch. Lab/visit storno clears `paidAt` and `paidByUserId`. No field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy and migration `20261110160000_paid_punch_actor`.


**Closeout (2026-11-10 bonus roster):** No new Scaffold ✅. AC-CLI-BONUS stays 🟡. CLI-53 stays SCREEN. Settings are a modal. The month lists staff HR added (`memberIds` on the saved schedule) from practitioners linked by `cpEmploymentId`, plus the saved lab and ultrasound doctors. Share of the period total, including the fund, sits before the name. Unsaved settings stay in the modal draft. No field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-09 bonus schedule):** No new Scaffold ✅. AC-CLI-BONUS stays 🟡. CLI-53 stays SCREEN. `/reports/bonus` stores the Nafta referrer/performer rates, 18 and 20 off the price, and a 5% common fund. The month uses completed procedures, labs, and visits. A person who both refers and performs keeps one price. No field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy and migration `20261109180000_bonus_schedule_json`.


**Closeout (2026-11-09 checkout edge + closed course file):** No new Scaffold ✅. AC-CLI-ASSIGN and AC-CLI-EPISODE stay 🟡. A paid cabin extra is seated only through the day before checkout. The guest sheet and the episode summary drop a row after the checkout day. A closed course does not offer a new diagnostics assign. A closed course Plan and İcra planı show delivered procedures, labs, and visits. Cancelled and unpaid no-show stay off. Open course plan is unchanged. No new negative spec. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-09 urine plus grades):** AC-CLI-LAB stays ✅ (existing negative path). No new Scaffold ✅. Seven urine rows take Yoxdur / + / ++ / +++. Droplet overlay applied; 32 saved `NEGATIVE` values became `NONE`. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-09 checkout leaves the lab journal):** AC-CLI-LAB stays ✅. No new Scaffold ✅. An OPEN course is the only one on the lab list, nurse sheet, cabin grid, open-attendance queue, and cashier. The night no-show sweep skips a closed course. Checkout and the stay cron cancel unfinished procedures and ORDERED labs and clear the room. Completed results stay. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-09 in-house reservation on pay):** AC-CLI-LAB stays ✅. No new Scaffold ✅. A lab or visit with an empty `reservationId` takes the episode reservation at cashier pay and stores it with `settledAt`. The staff Word unpaid toast is en/az/ru. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-09 staff Word blank):** AC-CLI-LAB stays ✅. No new Scaffold ✅. `POST /api/lab-orders/[id]/blank` uses the lab work gate, so release-after-pay is enough for the staff Word file. Guest print still requires `settledAt`. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-09 paid lab repeat):** AC-CLI-LAB stays ✅ (existing pay-gate path). No new Scaffold ✅. Open package labs and in-progress package visits still drop an unpaid duplicate. Completed and published package labs do not. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-09 infect biochem own blank):** No new Scaffold ✅. AC-CLI-LAB stays ✅. `LAB-BIOCHEM-INFECT` gets its own intake row and the 30-day blank. Standart/Premium/Derma/Detoks do not accept a blank. Other package labs that already had a window, including `LAB-INFECT`, keep it. Inactive services stay off the list. Saving a fresh date still cancels the ORDERED in-house order. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy and migration `20261109140000_infect_biochem_own_blank`.


**Closeout (2026-11-09 seating save):** No new Scaffold ✅. AC-CLI-ASSIGN and AC-CLI-OPEN-ATTEND stay 🟡. First save asks the start hour in its own dialog. A plain add does not lift the seated quota tail. Minus cancels the latest not-started future session, including a hand-moved latest, and does not re-lay open attendance. Paid and package horizon misses share the checkout-morning answer. Cabin-only misses jump to the next free cabin on the 5-minute grid. `noShowBurnsQuota` defaults on for cabin and open attendance. Unit path `__tests__/procedure-slot-scan.spec.ts` covers the cabin jump only. No field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy and migration `20261109120000_no_show_burns_quota`.


**Closeout (2026-11-09 urine salts list):** AC-CLI-LAB stays ✅ (existing negative path). No new Scaffold ✅. `U-SALT` stays QUALITATIVE; 12 crystal phrases added beside Yoxdur in `lab-blank-norms.json`. Gate/Pilot unchanged. `clinic.yaml` untouched. Overlay applied on the Nafta clinic droplet; clinic process restarted.


**Closeout (2026-11-09 bath series second pass):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Elective create/reschedule uses `listClinicDays`. Recalc replays the seated bath block and still seats new baths from the next day. No new negative spec. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-09 bath series + clinic calendar):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. `listClinicDays` uses the clinic week and manual day overrides only. A new naftalan batch continues baths already seated, so the owed rest stays a rest. Regime cards ignore seating fields (`dayBlock`, `seatMiss`, `restYmds`, `bathSequence`) and group `NAFTALAN_BATH` with the bath SKU. Unit path in `bath-calendar.spec.ts` and `cli57-package-assign.spec.ts`. No field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-09 stay-day grid chrome):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. The procedure modal keeps a fixed height. Columns are sized for 23 days and do not stretch on a shorter stay. Gray cells are outside the stay, Sundays, and checkout. Past working days of the stay are pale pink. Saturday stays a short working day. A row click focuses that procedure. The month name sits centered over its days. Dates and dots are centered. Today is a thin rule on both sides of that column. The modal split is 40% assign / 60% grid. No new negative spec. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-09 episode card chrome):** No new Scaffold ✅. AC-CLI-EPISODE stays 🟡. Add sits above the doctor legend boxes. Anamnesis author and pencil sit inside the box. Print, history, and plus sit on the tab row. Plan has no outer box. A seated plan row is name, gray bold time, and code, then regime (blank when there is none), then icons. An unseated row is name, code, and regime, with no clock. Second pass: the middle column does not fall back to the order status. İcra planı has no Prosedurlar heading. No new negative spec. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-09 stay-day grid):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. The procedure modal is full size, split in half. The right half is a date grid of saved sessions. Saxla stays open. An unseated package row returns to the remaining quota, including when the modal is opened again. Second pass: the day-grid hint omits an empty time or cabin. No new negative spec. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-09 checkout horizon + catalog search):** No new Scaffold ✅. AC-CLI-ASSIGN and AC-CLI-OPEN-ATTEND stay 🟡. Open attendance uses the day before checkout; the dialog seats that leftover, including open attendance. Catalog search filters the extra accordions by row name or group title. Second pass: the assign-modal ADR now says open attendance takes the checkout day and is not moved onto a cabin. No new negative spec. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-09 episode card boxes):** No new Scaffold ✅. AC-CLI-EPISODE stays 🟡. The card shows one course in Personal + Course legend boxes; the patients list holds the other courses. An empty expand and a failed load stay on that row. No new negative spec. Gate/Pilot unchanged. `clinic.yaml` untouched. Image `dev-c4224ee` deployed.


**Closeout (2026-11-08 regime cards):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Cards split by regime; minus cancels that regime's unfinished ids; OPEN reseat is one queue per code. Unit path only (`assignedAggGroupKey` / `regimeFingerprint`). Second pass: minus and a paid draft stay on that regime; lab and visit rows in the procedure modal keep their own lane. No field negative path. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-10 access denied):** No new Scaffold ✅. AC-CLI-RBAC stays 🟡. Missing screen grant opens `/access-denied`. Role API deny uses `code: FORBIDDEN`. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-10 clinic entity access grid):** No new Scaffold ✅. AC-CLI-RBAC stays 🟡 and out of BE rollup. `/admin/access` is an entity grid. Catalog version 2 copies read keys once and splits master data, working hours, workforce, ops wipe, fiscal, and billing read. Users and logins use `admin:access_manage`. Appointment list and calendar require the read key. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-07 Sollyuks cabin repair):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Droplet only: 87 SCHEDULED `SVC-SOLLYUKS` moved off `WO-ROOM-2/3/21/22` onto `WO-ROOM-29/30`. 27 used a recoverable original minute; 60 were packed into same-day free gaps. One Saturday 7 Nov pair still shares a minute. `restore-sollyuks-type.sql` and `remap-solyuks-to-sollyuks.sql` removed. No negative suite. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-07 urine color and clarity lists):** AC-CLI-LAB stays ✅ (existing negative path). No new Scaffold ✅. `U-COLOR` and `U-CLARITY` stay QUALITATIVE; option rows added on the droplet and in `lab-blank-norms.json`. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-06 working-hours admin API map, second pass):** No new Scaffold ✅. AC-CLI-RBAC stays 🟡. Exact `ROUTE_PERMISSION_EXACT["/admin/working-hours"]`; schedule load-error UI; specs assert `schedule-recalc`/`schedule-reseat` unmapped; ADR + module-map SA-only note. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-06 working-hours admin API map):** No new Scaffold ✅. AC-CLI-RBAC stays 🟡 (out of BE). `clinic-days` / `peak-rules` added to `ADMIN_API_PREFIX_PERMISSIONS` → `screen:admin.settings`; inventory `scripts/audit-admin-api-map.mjs` + `__tests__/admin-api-prefix-inventory.spec.ts` + permission specs. Schedule recalc/reseat remain platform SA only (not settings). CLI-59 stays SCREEN. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-06 diagnostic modality save + create default):** AC-CLI-LAB stays ✅ (existing negative path). Service edit save used stale `setForm({...form})` and could drop Modality; fixed with `formRef` + functional updates. **Second-pass:** same pattern on modality / category / analyte editors + `saveAnalyte` reads `formRef`. Create still defaults Modality by Növ (`lab_panel`→LAB). Droplet `LAB-GLU` set to LAB. No new Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-06 second-pass OPEN-first + lab omit):** No new Scaffold ✅. AC-CLI-OPEN-ATTEND stays 🟡 — OPEN-first also on `/print/episode` and card `mergeDays` (Plan/History). AC-CLI-PRINT stays ✅ — ADR `clinic-print-forms` records lab omit-empty; USM unchanged. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-06 lab print omit empty):** AC-CLI-PRINT stays ✅ (existing missing-source negative path). Lab blank omits empty / dash / catalog-range-echo rows and renumbers 1…N (`omitEmptyLabPrintValue`; `__tests__/print-lab-omit-empty.spec.ts`). USM unchanged. No new Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-06 open-attendance matrix bands):** No new Scaffold ✅. AC-CLI-OPEN-ATTEND stays 🟡 (out of BE). Resource matrix draws the day queue on the procedure cabins as a morning band and an afternoon band; waiting is the same on both, arrivals split at lunch start. Unit path `summarizeOpenAttendanceBands` in `__tests__/open-attendance.spec.ts`. UAT §11b still open — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-06 OPEN-first day sort):** No new Scaffold ✅. AC-CLI-OPEN-ATTEND stays 🟡 (out of BE). Plan/print/nurse/`groupDays` sort OPEN unseated first that civil day; unit path in `__tests__/open-attendance.spec.ts`. UAT §11b still open — not Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-06 day-1 package night toasts):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Day-1 open maps `QuotaBelowMinError` → `PACKAGE_NIGHTS_BELOW_MIN` and missing template → `TEMPLATE_NOT_FOUND` with localized error toasts; toast key unit path `__tests__/day1-program-toast.spec.ts` (not a full AC negative suite). Hotel nights guard remains debt. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-06 extra-tickets OPEN-only):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. `/reception/extra-tickets` lists procedures/labs/visits only when the clinical episode is `OPEN` (every scope). Checked-out / CLOSED courses stay off the desk. No new negative suite. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-06 CP-CHANNELS second-pass):** Platform AC-CP-CHANNELS — `REVENUE_EVENT` assert before visit/procedure/lab COMPLETED (Finance) and hub visit settle-confirm. No new clinic Scaffold ✅; does not reopen AC-CLI-* ✅. Gate/Pilot/`clinic.yaml` untouched.


**Closeout (2026-11-05 working hours second pass):** No new Scaffold ✅. Settings no longer edits day/peak hours (link to working-hours). Appointments grid follows `listClinicDays`. AC-CLI-SAN/MD unchanged. CLI-59 stays SCREEN. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-05 working hours + peak journal):** No new Scaffold ✅. AC-CLI-SAN and AC-CLI-MD stay ✅ (window unit path `__tests__/procedure-day-window.spec.ts`; no new negative suite for calendar/peaks). CLI-59 stays SCREEN. Saving calendar or peaks does not reseat. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs migrate + image deploy.


**Closeout (2026-11-05 execution-plan chip):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. The package tab id is unchanged. Paid and unpaid study scales render on that tab. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-05 extra tickets date pickers):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. The extra-tickets period is kit `DatePicker` (`gg.aa.iiii`). The API still takes `YYYY-MM-DD`. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-05 catalog range is not a result):** No new Scaffold ✅. AC-CLI-PRINT stays ✅. A lab result that only repeats the catalog range (`0.9-5.0 #` on LYM# / MXD# / NEUT#) prints as a dash with no norm and no flag. The order screen does the same. A numeric result stays. No new negative suite beyond `lab-analyte-norms.spec.ts`. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-05 infection note parentheses):** AC-CLI-PRINT stays ✅. The boxed note no longer prints the method name in parentheses (az/ru/en). No new Scaffold ✅. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-05 infection card note + diagnostics row):** No new Scaffold ✅. AC-CLI-LAB stays ✅. AC-CLI-ASSIGN stays 🟡. The lab blank prints a boxed PCR note when the order has an express card analyte (HBsAg, HCV, syphilis). The diagnostics assigned row uses the procedure order: title and trash, package stepper, extra price beside the extra stepper. No new negative suite. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-05 auto block members):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. Auto lab and visit blocks book every catalog member of the block. The quota key is not a service code. On the clinic droplet, short auto quotas were raised to the member count (Premium USG 14, gyn/uro blocks 2), 20 open package orders whose code was not a catalog service were cancelled, and open courses were re-applied. Closed courses were left. Gate/Pilot unchanged. Sprint-Index S-23 notes the repair. `clinic.yaml` untouched.


**Closeout (2026-11-05 package biochem own blank):** No new Scaffold ✅. AC-CLI-LAB stays ✅. Standart, Premium, Derma, Detoks, and infect biochemistry accept a guest blank for 30 days. Saving the date cancels an ORDERED order stored as the panel or its quota key, so it is not billed. A block with no catalog member is not booked as the quota key. A quota key resolves to the panel on this course's template only. A fresh blank is not recreated as a paid open lab. No new negative suite. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy; the day count is already on the clinic droplet.


**Closeout (2026-11-05 package-only catalog map):** AC-CLI-LAB stays ✅. Guest diagnostics modal now keeps `packageOnly` and `categoryActive`. `/lab-orders` and walk-in labs and visits omit `packageOnly` rows. The night master image already filtered; the map dropped the flag. No new negative suite. Gate/Pilot unchanged. `clinic.yaml` untouched. Needs image deploy.


**Closeout (2026-11-05 droplet package-only biochem):** AC-CLI-LAB stays ✅. The four biochem panels are `package_only` in the clinic DB. Image `clinic:master-72341e9` guest card and lab-order picker do not filter that flag (`03cde3482` is on `dev`, not in this master image). No new negative suite. Gate/Pilot unchanged. `clinic.yaml` untouched.


**Closeout (2026-11-05 blank Tarix + serology options):** AC-CLI-PRINT stays ✅. Lab and USM blanks print one **Tarix** (issue date; print code waits for image deploy). HBsAg, HCV/`Anti-HCV`, and RPR gain `WEAK_POSITIVE` in `lab-blank-norms.json`. That overlay is on the clinic droplet DB. No new negative suite. Gate/Pilot unchanged. Sprint-Index note only; `clinic.yaml` untouched.


**Closeout (2026-11-05 own lab blank, second pass):** Package assign of a lab already covered by a fresh blank returns 409 `BROUGHT_IN_ACCEPTED`. Saving the blank cancels an `ORDERED` lab for that code. No new negative suite, so this does not open Scaffold ✅. AC-CLI-LAB unchanged. Gate/Pilot unchanged.


**Closeout (2026-11-05 own lab blank):** No new Scaffold ✅. `DiagnosticService.broughtInMaxDays` and `EpisodeBroughtInResult`. Stale or future dates return 400. Auto-apply skips a fresh blank. AC-CLI-LAB stays as it was. Gate/Pilot unchanged. Sprint-Index and `clinic.yaml` untouched.


**Closeout (2026-11-05 droplet route axes):** Same migration applied on the clinic database. No new negative suite and no Scaffold ✅. The three naftalan-name BATH collisions are data, not an AC reopen. Gate/Pilot unchanged.


**Closeout (2026-11-05 paid lab on episode open):** No new Scaffold ✅. AC-CLI-LAB stays as it was. `autoPaidOnOpen` on a lab panel creates one `forcePaid` order with `releaseAfterPay` and `autoPaidStay` at episode open. A package or finished order of the same code does not block the paid one; an open non-package order does. Missing price is recorded and does not fail the open. `closeUnpaidDiagnostics` skips `autoPaidStay`. Contour no longer zeros extras. No new negative suite. Gate/Pilot unchanged.


**Closeout (2026-11-05 settings chips + service route axes):** No new Scaffold ✅. AC-CLI-LAB and AC-CLI-ASSIGN stay as they were. An explicit package route is stored only when `fulfillmentExplicit` is set; older lab/exam rows still follow kind. Menu surface overrides the diagnostic lane when set. No new negative suite for these axes. Gate/Pilot unchanged. Sprint-Index and `clinic.yaml` untouched.

**Org payment methods Sync (2026-11-05):** Cashier settle modal reads `GET /api/payment-methods`; LOCAL settle asserts enabled codes. SoR is Platform AC-CP-PAY-METHODS 🟡 (out of BE rollup). Does **not** reopen any Clinic Scaffold ✅; Pilot `[ ]`; Sprint-Index and `clinic.yaml` untouched.


**Closeout (2026-11-04 guest blank after pay + reception day sheets):** AC-CLI-LAB stays ✅ (pay-gate negative path: lab and the staff patient card work `releaseAfterPay`, guest blank and course print stay closed). AC-CLI-ASSIGN stays 🟡. Gate/Pilot unchanged. The switch is `DiagnosticService.guestBlankRelease`, not a service code.


**Closeout (2026-11-04 open lab duplicate + diagnostic lane):** AC-CLI-LAB stays ✅ (existing `lab-order-cancel` negative path; check is now per patient inside the create transaction; an older open order wins over a newer completed one; unlinked ECG/US/endoscopy leave the analyses lane — `lab-order-lane.spec.ts`). Gate/Pilot unchanged. Live duplicate cleanup not run.


**Closeout (2026-11-04 fizio + special pool script):** applied on the clinic droplet after dump `/root/era-clinic-2026-11-04.sql.gz`. Premium 54+54 → 108 and Derma 57+42 → 99 on `SVC_FIZIO_POOL`, daily cap 10. Detoks physio cap 10, quantity 49 (no special pool). Four open courses retargeted; no session cancelled by the script. AC-CLI-ASSIGN stays 🟡. Gate/Pilot unchanged.


**Closeout (2026-11-04 blank Tarix + dash):** AC-CLI-PRINT stays ✅. Lab and USM blanks label the two dates **Tarix** (draw, then result). A dash result keeps no norm and no flag on the blank and on the order screen. An empty cell still shows the catalog norm while it is being filled. Gate/Pilot unchanged.


**Closeout (2026-11-04 lab/USM blank signer + dates):** AC-CLI-PRINT stays ✅. Modality signer and sample/result dates are on the existing blanks, not a new AC. Gate/Pilot unchanged.


**Closeout (2026-11-02 print extra language + lab rooms):** AC-CLI-LAB stays ✅ (room numbers return for episode-read without a practitioner; existing negative path). CLI-34 print extra language is a branding option on the existing guest sheet, not a new AC. Gate/Pilot unchanged.


**Closeout (2026-11-03 extras draft + blank performer):** AC-CLI-ASSIGN and AC-CLI-OPEN-ATTEND stay 🟡 (draft +/− until Saxla; tail drop + OPEN repack from today; no new negative spec, not Scaffold ✅). AC-CLI-PRINT stays ✅ (performer name on lab/USM uses the existing missing-source path). Gate/Pilot unchanged.


**Closeout (2026-11-03 yesterday start + diagnostics print):** AC-CLI-ASSIGN stays 🟡 (yesterday only when the course has no seated procedures; older dates and later saves snap to today; yesterday rows stored `COMPLETED`; no new negative spec, not Scaffold ✅). AC-CLI-PRINT stays ✅ (studies list includes package and payable visits; existing missing-source negative path). Gate/Pilot unchanged.


**Closeout (2026-11-02 nurse list + lab clicks):** AC-CLI-OPS stays ✅ (nurse day list and `/print/nurse-day` are the same CLI-26 board; existing negative path; no Scaffold reopen). AC-CLI-LAB stays ✅ (grid click + `LAB_TECH` episode read for the room filter; existing lab negative path). Gate/Pilot unchanged.

**BE deepen (2026-08-17):** Green Scaffold BE wave 5 — negative-path suites `__tests__/cli-*-negative.spec.ts`.

**Civil date labels (2026-10-30, display pass 2026-10-31):** Print sheets, episode labels, the patient stay date, and package-transfer dates render `дд.мм.гггг` via `bakuDateDisplay`. Package start, practitioner cycle anchor, exception date, and same-day-until use `DatePicker`. Pickers and the same-day API instant stay `YYYY-MM-DD` / noon UTC. No Scaffold ✅ / Pilot change.  
**Scope-cut:** AC-CLI-LAB = lab orders ops (not live HL7). AC-CLI-CASH = cashier settle/ops (not live KKM). HL7 CLI-23 + fiscal CLI-24 = External residual (like Hotel HOT-02).

**Stay reconcile (2026-11-02):** lost hotel lifecycle events are retried from the hotel outbox. The clinic pass at 06:00 and 18:00 Asia/Baku opens a missing in-house course, closes a checked-out or departed guest, and copies package, room, name, sex, and birth date. Does **not** lift AC-CLI-SAN-PAX or AC-CLI-EPISODE off 🟡. CLI-54 stays SCREEN.

**In-house room on the course (2026-10-30):** `handleRoomChanged` and `handleStayProductChanged` write `roomNumber` on every OPEN episode of the reservation and on in-progress visits. The card move already publishes `ROOM_CHANGED` through relocate; an in-house schedule room change publishes the same event. Does **not** lift AC-CLI-EPISODE off 🟡. CLI-55 stays SCREEN.

**Package / OPEN / home deepen (2026-10-30):** `prescribeExtras` OPEN day-buckets across stay; Saxla unseats unfinished same daily-cap block and reseats with new lines; package modal № 1…N; `/` + executive `from`/`to`; sanatorium arrival column; diagnoses Fəsil `CatalogField`; ICD chapter I/XIV `titleAz` short. **Second-pass:** Pay / walk-in settlement keeps OPEN day-bucket (no re-pin); list sort `arrival`; home copy range-neutral. Does **not** lift AC-CLI-ASSIGN / AC-CLI-OPEN-ATTEND off 🟡. CLI-57 / CLI-62 stay SCREEN.

**Paid diagnostics from episode (2026-11-01):** over-quota lab/imaging/visit → `LabOrder`/`Visit` + folio/settlement keys `lab-ticket-`/`visit-ticket-`; unpaid priced rows off `/lab-orders` until `settledAt`. Diagnostics tab SCREEN. **Second-pass:** GET/`publish`/`complete`/`blank`/print refuse unpaid; package `extras-prescribe` merges pending diagnostics for list/delete; walk-in lab `forcePaid`. **UX polish:** kit `Field` time + date-only visit stamp; Baku draft; Lab/Visit i18n; walk-in extras +. **Card UX (amended):** package burns always `amountNet=0` + heal; pending = real paid only; Diagnostics modal = Package lanes (**assignedStudies** locked, group accordion, Ödəniləcək; **without Pay**); Paket/Diaqnostika **red unpaid scales** → blue merge after Pay; pay desk `/reception/extra-tickets` (labs+visits; kind badge; title search; MIXED_PATIENT; **2026-11-05** list scope due/overdue/noshow/issued/all — pay and cancel only due and overdue; the due desk also keeps today's already-paid rows (amber) with Appointment and Payment columns; completed with no cheque and zero-amount rows stay out of those two; inverted dates ask for a period); `QUOTA_REMAINING`; intake prefers inPackage. **Visit pay-gate:** unpaid priced visits refuse complete/CPOE/diagnosis/Rx (`visit-pay-gate.spec.ts`). Does **not** demote AC-CLI-LAB ops Scaffold ✅; does **not** lift AC-CLI-ASSIGN off 🟡. Gate / Pilot / edition unchanged.

**Patient assignment ledger (2026-11-01, CLI-64):** `/reports/patient-assignments` + print — one episode; procedures/labs/visits; room+kind filters; amount after payment acceptance. **Second-pass:** print RBAC mapped; room options stable under filter; empty visit lines ≠ inPackage (`visitLinesAreInPackage`). SCREEN. AC-CLI-ASSIGN-LEDGER 🟡 out of BE rollup. Gate / Pilot / edition unchanged.

---

