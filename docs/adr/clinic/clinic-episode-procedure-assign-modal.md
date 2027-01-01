# ADR: Episode procedure assign (package balance menu + paid extras)

**Status:** Accepted — implementing **SCREEN** (CLI-57). Not SHIPPED / not Pilot-ready. **2026-12-16:** paid same-day repeat and clinic paid-placement mode are stored only ([clinic-paid-placement-settings.md](./clinic-paid-placement-settings.md)); the current modal does not read them. Session parameter edits stay on the same cabin ([clinic-session-param-change.md](./clinic-session-param-change.md)) and do not create contraindications.

**Date:** 2026-09-04

**Coverage:** CLI-57 — extends CLI-31 / CLI-51 / CLI-52 / CLI-55 / CLI-56 · extras path amends HOT-06 Issue-ticket order · nurse gate CLI-26

Related: [clinic-doctor-confirmed-fifo-planning.md](./clinic-doctor-confirmed-fifo-planning.md) · [nafta-program-quota-knots.md](./nafta-program-quota-knots.md) · [clinic-episode-as-clinical-course.md](./clinic-episode-as-clinical-course.md) · [clinic-episode-care-team.md](./clinic-episode-care-team.md) · [clinic-procedure-day-ops.md](./clinic-procedure-day-ops.md) · [clinic-cashier-ops.md](./clinic-cashier-ops.md) · [hotel-elektraweb-reverse-folio-post.md](./hotel-elektraweb-reverse-folio-post.md) · [sanatorium-vnext.md](./sanatorium-vnext.md)

---

## Context

Sanatorium treatment card (`Müalicə kartı` / episode card) today shows:

1. Compact **procedure quota** bars (`quotaUsed` / `quotaTotal` from `ProgramProcedureBalance`).
2. A flat **proposed plan** list: package instantiate → `buildProposedPlan` expands (nearly) all quota into `PROPOSED` rows → doctor checkboxes → `POST /api/procedures/confirm` → FIFO placement.

That UX forces a long scroll of same-named sessions (e.g. many ozone rows), conflates “remaining entitlement” with “already in circulation,” and treats paid extras with an Issue-ticket-first path that is easy to desync from guest consent and folio truth.

Product intent (Nafta ops, 2026-09-04):

- Doctors assign from a **package balance menu**, not from a pre-expanded PROPOSED sheet.
- **One Save** on the planning modal commits draft → planner; Cancel discards draft.
- **Additional (paid) procedures** are prescribed on the card but enter the schedule only after reception/hotel payment + ticket.
- Stay length and procedure burn stay roughly **1 code / category / day** so early checkout and quota recalc stay coherent.

Intake diagnostics / labs (`+ Lab`, ECG/USG intake, etc.) are **out of scope** for this ADR’s assign UI (separate card blocks).

---

## Decision

### D1 — Home surface: Müalicə kartı

Assignment and schedule live on the **episode treatment card** (opened from `/sanatorium`), not a separate screen.

| Zone | Role |
|------|------|
| Program line | `programCode`, remaining stay days |
| Quota summary | Existing progress bars — **read-only** compact view of package balance |
| Assign blocks | Two headings with `+`: **Procedures in package** · **Additional procedures** |
| Schedule | Stacked **cards** (one under another): date/time, name, status — not a second proposed checkbox list |

`+` opens the planning modal for that block. Card gates from CLI-55 / CLI-56 remain in force (care team, anamnesis, complaints where already required).

### D2 — Package planning modal (master–detail, one commit)

Single modal; **no nested second modal**.

```
┌──────────────────────────────────────────────────────────────┐
│  Procedures in package                         [Save] [Cancel]│
├────────────────────┬─────────────────────────────────────────┤
│ Left — menu        │ Right — assigned (committed + draft)    │
│ name · remaining R │ active: name · qty · delete / edit qty  │
│ from T · [+]       │ consumed: name · qty · grey locked      │
│                    │                                         │
│                    │  [optional form overlay on the right]   │
└────────────────────┴─────────────────────────────────────────┘
```

1. **Left:** package lines from `ProgramProcedureBalance` (and template names): procedure name, remaining count, `+`. Not an expanded session list.
2. **Right:** one card per SKU + quota + regime (sites, laterality, apply mode, physio fields — not the translated label or the note). The same regime from the package and from paid extras shares that card; the paid count is its own row. A different regime is another card, ordered by the first session of that regime. Title is `Name ×qty (draft)`; that regime's params sit under the title. Finished sessions stay on the same card as a done count. Minus peels not-yet-started / unpaid only (stops at kept/done). Plus stays while stay free days remain — even on a consumed/locked card — growing package rem first, then paid extras. Card actions are compact icons (+ / − / replace / delete).
3. **`+` or edit:** form **overlays the right column** (drawer/panel inside the same modal) — type-gated physio fields, sites, note, **quantity**. [Done] on the form only updates **draft** on the right.
4. **Save (modal):** one `POST /api/sanatorium/episodes/:id/package-assign/commit` — adjust, package lines, staff prefs, and extras in one database transaction under an episode lock. **Cancel:** discard draft; DB unchanged. Opening the card is GET only.
5. **Reopen:** right side shows last committed state. Doctor may increase qty on an active right row, or use **All** (fill remaining for that line / selection), then Save → planner **incrementally** places only the delta (does not move fixed history).

### D3 — Quantity and field semantics

- Quantity **≠** one schedule card: `qty = N` means **N sessions**, planner spreads them (see D5).
- Right column shows **aggregates** (`Ozone ×7`); schedule zone on the card shows **per-slot cards**.
- Qty edits (+/−) stay on that regime card. Minus cancels the latest not-yet-started session of that regime. Plus appends a session of that regime after every card of the code. Saxla then reseats movable OPEN sessions of the code in that order, one per working day, closing a hole by shifting the later cards. Started, completed, paid, and hand-moved sessions stay on their day. A paid plus does not spend package quota. Closed days are skipped. Sessions that do not fit the stay are reported.
- Placement times are **automatic** (FIFO / incremental engine). Saxla seats **new** modal lines in add order (first row first); already `SCHEDULED` rows stay. A new in-package SKU past **that block's** daily distinct cap is `day_full`, not `no_staff`. Paid extras skip that cap. No slot picker in the doctor form in this slice.

### D4 — Lazy assign replaces package pre-expand (amends CLI-31 UX)

For **in-package** treatment lines:

1. Instantiating a `ProgramInstance` still creates **balances** (`ProgramProcedureBalance`) via `resolveBlockQuotaTotal` — FIXED knots or DAILY_RATE per-block modes (CLI-51).
2. System **does not** require expanding the full remaining quota into `PROPOSED` rows for the doctor to work (`buildProposedPlan` as the primary doctor UX is deprecated for this card).
3. Modal Save (package) creates the delta of orders and places them onto resources (same placement engine as today’s confirm path: incremental context, rotation, gaps).
4. Remaining on the left:  
   `R = quotaTotal − consumed − in_circulation`  
   where **consumed** ≈ COMPLETED (and any status product treats as burned), **in_circulation** ≈ committed non-completed scheduled/checked-in (and draft reserved only inside an open modal session). Exact status→bucket mapping is an implementation detail; product rule is: left never double-sells the same unit.

**Day-1 auto is removed (2026-10-19).** The package opens after the therapist stage. There is no separate “fill today” button.

**Daily cap lives on the package block (2026-10-19), not on Tenant:**

- `ProgramTemplateProcedure.dailyDistinctCap` (1–12) on every block kind. Empty means **1**. The screen no longer hides the cell for massage or other kinds, and the code no longer substitutes physio 3 / bath 1 / paraffin 1.
- SatAdmin sets it on `/admin/program-templates`. The entitlement snapshot stores the same field for the open stay.
- Guest balance on a new course and on recalc (one course, all open courses, and a stay-date change) caps a per-night block at non-Sunday stay nights × that daily number, and never above the package knot. Per-stay blocks (labs, exams) keep the knot.
- When the stay days are full, Save asks whether leftover package rows go on checkout morning and leaves the modal open — **except** when checkout is Sunday or clinic-closed (`isCheckoutMorningSoftEligible`): then no ask, noon-hold PROPOSED is released, quota returns. Timed rows must finish by 12:00. Open attendance takes that calendar day and is not moved onto a cabin. Paid extras with the same horizon miss share that checkout-morning answer. **Amendment 2026-12-04:** horizon leftovers include `same_day` and `day_full` (not only `no_slot` / `no_day`) — Saxla must not red-toast those when the ask opens; PROPOSED stay held for pin. A package row that still has no day after that answer is deleted and the quota returns to the remaining balance. The modal keeps a fixed height. The right half is a stay-day grid (one row per regime). Columns are sized for 23 days (max stay plus one day before check-in and one after checkout) and do not stretch when the stay is shorter. The header shows the stay month name centered over its days, then the day number, then a short weekday. Assign cards and grid params omit planner day-block («N gün»). There is no Saxla №1 order-hint banner (№ badge only). Dates and dots are centered. Today is a thin rule on both sides of that column. The modal split is 40% assign and 60% grid. Gray cells are days outside the stay, Sundays, and checkout. Past working days of the stay, including a past Saturday, are pale pink. Saturday stays the short working day. Today has a thin mark. A click anywhere on the row focuses that procedure. A dot is the saved plan only: package, paid (amber), or done. Labs and visits are not on that grid.
- A massage procedure (a type that has an active masseur skill) shows one masseur field on that line. Empty means any free skilled person. A surname keeps the pool to that person and the planner keeps searching later hours. Package sessions and paid sessions of the same procedure share the surname. Changing or clearing it reseats only sessions that are not before today (Asia/Baku) and not `manuallyAdjusted`. If the new masseur has no free slot, that session stays with the previous masseur and the previous slot; the response lists it in `unmoved` and the modal shows an alert (az/ru/en). Open attendance that is still today or later only stores the name. COMPLETED, CHECKED_IN, NO_SHOW, and CANCELLED stay.
- A paid extra does not spend the block's daily cap. The same procedure code still cannot be seated twice on one Baku day.
- A bath or paraffin **Əvəz et** writes `XFER-{predecessor}--{sku}`. The substitute spends `dailyDistinctCap` and `dailyUseCap` of the replaced block (`fromCode`), not the substitute SKU's own block. Two substitutes of the same predecessor share that block's cap and can be refused `day_full` while the substitute's own block still has room. A legacy `XFER-{sku}` with no predecessor still uses the target SKU's first block. The same SKU stays once per Baku day. Remaining counts on the predecessor and on the XFER line stay as they are. Unseat and reseat of an unfinished block tail use that same block.

### D5 — Stay ↔ burn sync (max one per category per day)

Planner constraint for package (and default for extras unless overridden later):

- **At most one session per procedure code (category) per calendar day** (Asia/Baku) for the episode.
- **Daily in-package cap:** distinct in-package SKUs **of that block** on a Baku day (`dailyDistinctCap`; empty = 1). A substitute counts in the replaced block (`fromCode`), not its own block. Paid extras (`inPackage: false`) do **not** count and may still land today. When the stay days are full, Save asks once whether leftover package rows and paid extras go on checkout morning until 12:00. Same-code collision jumps the **whole next work day**, not +5 minutes.

Consequences:

- Lengthening stay → `recalcProgramQuotas` raises `quotaTotal` → left remaining grows → doctor All / qty↑ → Save places forward days only.
- Shortening stay → drop **future non-consumed** scheduled slots past the new end; return unused quota to the left. Do **not** silently delete COMPLETED. If consumed already exceeds new `quotaTotal`, surface **over-quota / pay** (rare if 1/day held).
- Package code change mid-stay: new left menu; prior assignments remain on the right (including grey consumed); orphan future lines handled per recalc rules (CLI-51 amended by explicit cancel of out-of-window SCHEDULED when stay shortens — see Consequences).

### D6 — Delete (package modal)

After Save has committed:

- Delete on an **active** right row (or qty decrease) removes corresponding **not-yet-consumed** plan slots immediately and returns quota to the left.
- **Unpaid extras** on the same unified card (draft or `PENDING_PAY`, not yet completed): trash is available and clears that lane's unpaid qty (Saxla `removals` / drop draft). Unpaid may be deleted even when the package half of the card is locked. Paid not-COMPLETED reverse stays Extra tickets (D8).
- **COMPLETED** never returns quota; package −/trash stay grey locked. Unified **+** is not gated by that lock (stay free + rem/extras — see Amendment 2026-12-02).
- **CHECKED_IN:** product default for v1 — **lock** like consumed-in-progress (no silent delete from the modal). Force-cancel remains a separate ops path if already supported elsewhere.
- Manual **Replace** (contraindication / swap code): UI Replace control — cancel SCHEDULED of from-code → if to-code in package, re-assign; else `PENDING_PAY` extras (FO manager). Auto `ProcedureSubstitutionRule` in the engine may remain.

### D7 — Who may assign

- Package and additional **`+` / modal Save:** any role with `api:procedures.confirm` (defaults: **DOCTOR**, **RECEPTION**, **CLINIC_ADMIN**). Care-team / anamnesis gates still apply on the episode.
- Reception is **not** the clinical author of choice, but Nafta desk ops require reception assign access (manual same-day paid, package assist). Primary clinical author remains doctor on care team.
- Reception owns **payment / ticket / decline** for extras (D8), stay/folio ops, and **4th same-day paid** confirm.
- Out-of-package **Replace** requires `api:procedures.fo_manager` (CLINIC_ADMIN by default; grant FO managers via `/admin/access` — not seeded as a separate role).

### D8 — Additional (paid) procedures — prescribe ≠ schedule

Doctor/reception uses a parallel modal (**same chrome:** searchable list + **physio form overlay** + modal Save/Cancel). Prices are **mandatory** on every pending line (unit + muted total).

#### Lifecycle

```text
Doctor Save (extras modal)
  → PENDING_PAY on the episode card (dedicated “Additional” block)
  → Plan tab and guest print follow Tenant.extraProcedureRoute
    (default PLAN_BEFORE_PAY: seated on its own day and cabin, unpaid mark)
  → NOT in the resource schedule, NOT nurse-check-in-able until pay or folio

Guest declines explicitly
  → delete pending

Guest silent until episode end / hotel check-out
  → auto-purge unpaid pending

In-house guest agrees at clinic reception
  → select one or more pending → [Pay]
  → (1) post hotel guest folio
  → (2) place into schedule
  → (3) print extra ticket ×3
  → nurse may check in only with ticket/payment gate

Walk-in (no room reservation)
  → same intent, different channel: pay at **hotel cashier**
    (e.g. Tibbi Ambulator / house folio path)
  → only after paid → schedule + ticket ×3
```

#### Cancel after payment (not COMPLETED)

- **Primary ops:** clinic reception removes not-COMPLETED extra → clinic posts **folio reversal (−charge)** to hotel / bridge.
- **Hotel-initiated void:** hotel is money SoT; clinic must accept an inbound signal/block and remove schedule + invalidate ticket so folio and plan do not diverge.
- COMPLETED extras are not undone by clinic delete; refund policy stays hotel-side.

#### Same pipeline candidates

- True **à la carte** extras (extras modal → `PENDING_PAY` → Pay).
- **Paid extra** (no remaining package quota): reception or the extras modal posts `inPackage: false`. It does not use the block daily cap and does not burn package quota. Completing a seated in-package line does not flip it to paid because the day already holds other package SKUs.

#### Nurse gate

Reaffirm CLI-26 / HOT-06: check-in of a paid extra **without** issued ticket / cleared payment → **blocked** (`TICKET_REQUIRED` or successor). Unpaid pending never appears as a ready nurse slot.

#### UAT / HOT-06 order change

Prior lab path (Issue ticket first, charge timing loose) is **amended** for this product canon to:

**Pay (folio or hotel cashier) → schedule → print ×3.**

Issue-ticket UI may remain the reception surface, but the button semantics become **Pay / Confirm & print**, not ticket-before-money.

### D9 — Card schedule zone

Below assign/summary:

- Only **in-plan** procedures (package placed + extras after pay).
- Presentation: **cards stacked vertically** (datetime, title, status, optional access code / resource).
- Pending extras stay in the Additional assign block, not in this schedule list.

### D10 — Package pool codes (`PHYSIO_POOL` / `PARAFFIN_POOL`)

Nafta PDF lines **Fizioprosedurlar*** / **Parafin*** map to entitlement buckets (`*_POOL`), not `ProcedureType` rows.

| Rule | Detail |
|------|--------|
| Never assign pool as SKU | `ProcedureOrder.procedureCode` is always a real catalog code |
| Burn column | `ProcedureOrder.packageQuotaCode` = pool code (or same as `procedureCode` for dedicated lines) |
| Modal `+` / All on pool | **Visible with SKU picker** — FO picks a real ProcedureType; Save burns pool via `packageQuotaCode` / `burnPoolCode`. |
| `PARAFFIN_POOL` eligibility | Types whose code/name match `/parafin|paraffin/i` |
| `PHYSIO_POOL` eligibility | Active treatment types (`needsSite` or physio-ish `SVC-*`), excluding paraffin and excluding codes that already have their own non-pool balance line (Naftalan, ECG, labs stay on dedicated quotas) |
| Day-1 auto | Skips pool + quota-alias rows that need a SKU picker |
| Reject codes | `POOL_NOT_ASSIGNABLE`, `POOL_SKU_NOT_ELIGIBLE`, `ALIAS_SKU_REQUIRED`, `ALIAS_SKU_NOT_ELIGIBLE` |
| Assign menu scope | Treatment lines: pools (`PHYSIO_POOL` / `PARAFFIN_POOL`), `NAFTALAN_BATH` alias, `WO-TR-*` / `SVC-*`. Intake labs/exams filtered out. |
| `NAFTALAN_BATH` resolve | Prefer `SVC-NAFTALAN-VANNASI-KISI/QADIN` by patient sex; **fallback** `WO-TR-72` / `WO-TR-68` when SVC seed missing. Sex `UNKNOWN`/empty + both genders → modal SKU picker (do not auto-pick). |

Named package lines (e.g. Naftalan) do **not** burn `PHYSIO_POOL` — they keep separate `ProgramProcedureBalance` rows.

### D11 — Non-goals (this ADR)

- Redesign of intake diagnostic / lab ordering UX.
- Final extras catalog control (category tree vs flat searchable) — searchable is v1.
- Changing knot math itself (CLI-51 `quotaFor`) except stay-shorten cancel of future slots and lazy-assign UX.
- Merging Naftalan (or other dedicated lines) into `PHYSIO_POOL`.
- Claiming SHIPPED / Pilot / edition `ga` — delivery wave + UAT required.

---

## Status model (informative)

Exact enum names are implementation choice; semantics required:

| Semantic | Package | Extra |
|----------|---------|-------|
| Draft in open modal | local only | local only |
| Prescribed, awaiting money | — | `PENDING_PAY` (card; plan and guest print when `extraProcedureRoute` is `PLAN_BEFORE_PAY`) |
| On resources | `SCHEDULED` (+ later CHECKED_IN) | same, only after pay |
| Done | `COMPLETED` (grey in modal) | same |
| Removed before consume | cancelled; quota back | pending delete or paid reverse |

---

## Consequences

### Product / UX

- Müalicə kartı becomes the SoT surface for **entitlement summary + assign + schedule cards**.
- Doctor cognitive load shifts from “confirm a wall of PROPOSED” to “pick from remaining + Save”.
- Reception owns guest consent and money for extras; doctor owns clinical prescribe.

### Engineering

- New/adjusted APIs: package assign commit (delta qty + fields → place); extras prescribe (`PENDING_PAY`); reception Pay (folio/cashier channel → place → ticket print); stay-shorten cancel future slots; episode-close purge unpaid extras; folio reverse on clinic cancel; inbound hotel void hook.
- Deprecate primary reliance on full `buildProposedPlan` for package doctor UX; keep placement engine (`placeConfirmedProcedures` or successor) and FIFO/rotation rules.
- Amend [clinic-doctor-confirmed-fifo-planning.md](./clinic-doctor-confirmed-fifo-planning.md): PROPOSED pre-expand is no longer the package happy path; day-1 auto button + lazy assign replace checkbox confirm-all-prefix UX.
- Amend extras UAT vs HOT-06 Issue-ticket-first ordering.
- RBAC: `api:procedures.confirm` for assign Save (doctor + reception defaults); `api:procedures.fo_manager` for out-of-package Replace; reception Pay/decline; nurse ticket gate.
- i18n az/ru/en for new strings; module-map routes when APIs land.
- Acceptance: new CLI-57 row + Implementation / Product-Readiness updates when SCREEN; COVERAGE actor columns; UAT-SMOKE UI paths for package Save, day-1 auto, extras Pay→print, nurse block, checkout purge.

### Risks

- Draft vs committed confusion if Save/Cancel not obvious — mitigate with disabled background card edits while modal open.
- Folio/bridge failure mid-Pay — transactional order: no schedule/print without successful charge enqueue/ack policy (document dual-run failure UX).
- 1/day rule vs existing rotation/substitution — planner must compose rules without double-booking same code same day.

---

## Implementation waves (suggested)

| Wave | Scope |
|------|--------|
| W1 | Card chrome: two assign blocks + keep quota bars; schedule as stacked cards; hide/retire proposed checkbox list for package |
| W2 | Package modal (D2–D6) + Save commit + day-1 auto + stay-shorten future cancel |
| W3 | Extras prescribe + PENDING_PAY + prices; reception Pay→folio→place→print×3; walk-in cashier channel; nurse gate; checkout purge |
| W4 | Folio reverse + hotel void inbound; Replace stub; over-quota into same Pay pipeline; UAT + acceptance closeout |

---

## Alternatives considered

1. **Keep full PROPOSED expand + confirm prefix** — rejected for package UX (scroll tax); engine may still use intermediate statuses internally.
2. **Per-row Save immediately SCHEDULED** — rejected; Cancel must nullify an editing session.
3. **Nested modal for procedure template** — rejected in favor of right-column overlay inside one modal.
4. **Ticket before payment** — rejected; money/consent first, then capacity and print.

---

## Amendment 2026-09-04 — hardening (SCREEN)

| Decision | Detail |
|----------|--------|
| `inPackage` | Explicit boolean on `ProcedureOrder` (not `amountNet <= 0`) for package vs paid |
| Pay | All-or-nothing selected extras; one system receipt `yyyymmdd-xxx` per Pay click (not typed) |
| Walk-in | Hide package assign when there is **no** `ProgramInstance` (ambulatory extras-only). Staff benefit / any WALK_IN with an instance shows package assign — [clinic-course-without-room.md](./clinic-course-without-room.md) |
| Replace | Seated in-package swap is one transaction (`replacePackageProcedures`: cancel `SCHEDULED`, create the new line, copy sites and physio fields). The modal does not call `/transfer` plus `/assign` for that swap. Bath leftover that is not a seated swap still uses `/transfer` (`XFER-*`). Out-of-package seated swap → `PENDING_PAY` (FO manager) |
| Physio | Form overlay (package **and** extras) with sites/fields/**laterality**; params under names in modal + print |
| Qty | Right column `+1` / `−1` stays draft until Save. Save sends `cancelOrderIds` inside the commit. `updateMany` matches only `PROPOSED` and `SCHEDULED`, so `CHECKED_IN` and `COMPLETED` are not overwritten. `cancelExcessPlannedSessions` counts `NO_SHOW` as locked when `noShowBurnsQuota` is not false, then syncs `quotaUsed` |
| CHECKED_IN | Locked in snapshot + API (`CHECKED_IN_LOCKED`); grey like COMPLETED for modal delete/qty↓ |
| Nurse | `mine=1` shows in-package or ticketed only; check-in `TICKET_REQUIRED` when `inPackage=false` |
| 4th same-day | Reception UI confirm → paid folio, `inPackage: false`, no package quota burn |
| Print extras | Field noise: **3× `window.open`** per procedure (`sheets=1&copy=1..3`); single open without `sheets=1` still prints 3 page-breaks |
| Legacy | `buildProposedPlan` no-op; hidden proposed checkbox UI removed |
| RBAC D7 | Reception may assign (`api:procedures.confirm`); FO manager permission for Replace out-of-package |

## Amendment 2026-09-07 — package pools (SCREEN)

| Decision | Detail |
|----------|--------|
| Pool codes | `PHYSIO_POOL` / `PARAFFIN_POOL` are entitlement only (D10); never `ProcedureOrder.procedureCode` |
| `packageQuotaCode` | Orders store which balance line was burned; `syncQuotaUsed` counts by this field |
| Modal | **Pool rows hidden** from left menu (named SKUs only). Legacy pool burn helpers remain server-side |
| Errors | `POOL_NOT_ASSIGNABLE`, `POOL_SKU_NOT_ELIGIBLE` |
| Day-1 | Skips `isPool` balance rows |
| Assign menu filter | Superseded 2026-10-22: snapshot membership + **Show in procedures**, not a code list |

## Amendment 2026-10-18 — bath quota transfer (SCREEN)

Unused **bath / naftalan / application** remaining (`quotaTotal − consumed − CHECKED_IN`) may move to another treatment SKU as **in-package** remaining (`ProgramProcedureBalance` `XFER-{sku}`).

- Does **not** auto-seat. Staff add from left block **Əvəz edilmiş prosedurlar** and Save as usual.
- COMPLETED / CHECKED_IN / IN_PROGRESS baths cannot be written off; only leftover + SCHEDULED/PROPOSED (cancelled when needed).
- ~~Mandatory contraindication: `PatientContraindication` `FULL_BODY` + reason note + `createdAt`.~~ **Superseded 2026-12-15 (amendment at the end of this section): a transfer writes no contraindication.** The reason stays on `ProgramQuotaTransfer`. A chief-doctor override of a contraindication that a doctor set explicitly is electronic only with `api:contraindication.override` and a written reason (amendment below). Everyone else is still a hard refusal.
- Not a folio extra and not admin naftalan→iod-brom substitution.
- Route: `POST /api/sanatorium/episodes/[id]/package-assign/transfer`.
- Night package recalc must not shrink `XFER-*` lines. Paid extras refuse while `XFER-{sku}` remaining exists (`QUOTA_REMAINING`).
- **2026-12-16.** Recalc (`recalcProgramQuotas`: stay extend/shorten, `MANUAL_RETRY` / package apply, course window, admin adopt-current preview and apply) sets each **template source** line to `max(knotTotal − netTransferredOut, quotaUsed)`, never below 0. `netTransferredOut` is `ProgramQuotaTransfer.qty` leaving that source minus qty returned onto it. A return is stored with `fromCode` = the XFER code and `toQuotaCode` = the source (`returnTransferQuota`). XFER lines are left as they are, so a transferred unit does not reappear on the source. `transferBathQuota` (still under the episode lock) refuses `INSUFFICIENT_UNUSED` when qty exceeds the unused seats on the line **or** `knotTotal − netTransferredOut` minus consumed and checked-in seats. The card envelope is source `quotaTotal` plus that source's XFER children; after this recalc those sum to the knot (12, not 12+10). This change does not rewrite rows by itself and does not change daily-cap attribution. Courses already inflated on production are listed by the read-only query below (source `quotaTotal` + XFER children above the template knot column). Knot pick is exact stay nights in Asia/Baku, else the greatest knot nights at or below the stay, else the smallest column — not linear interpolation.

```sql
-- Read-only. Lists courses where source quotaTotal + XFER children exceed the knot column.
WITH stay AS (
  SELECT
    pi.id AS instance_id,
    pi."episodeId",
    pi."programCode",
    pi."templateId",
    GREATEST(
      0,
      ((pi."endsOn" AT TIME ZONE 'Asia/Baku')::date
        - (pi."startsOn" AT TIME ZONE 'Asia/Baku')::date)
    ) AS nights
  FROM "ProgramInstance" pi
),
xfer AS (
  SELECT
    b."instanceId",
    split_part(substr(b."procedureCode", 6), '--', 1) AS source_code,
    SUM(b."quotaTotal")::int AS xfer_total
  FROM "ProgramProcedureBalance" b
  WHERE b."procedureCode" LIKE 'XFER-%--%'
  GROUP BY b."instanceId", split_part(substr(b."procedureCode", 6), '--', 1)
),
src AS (
  SELECT
    s.instance_id,
    s."episodeId",
    e."roomNumber",
    s."programCode",
    s."templateId",
    s.nights,
    x.source_code,
    srcb."quotaTotal" AS source_total,
    srcb."quotaUsed" AS source_used,
    x.xfer_total
  FROM xfer x
  JOIN stay s ON s.instance_id = x."instanceId"
  JOIN "ProgramProcedureBalance" srcb
    ON srcb."instanceId" = x."instanceId"
   AND srcb."procedureCode" = x.source_code
  LEFT JOIN "ClinicalEpisode" e ON e.id = s."episodeId"
),
picked AS (
  SELECT
    src.*,
    (
      SELECT k.qty
      FROM "ProgramTemplateQuotaKnot" k
      WHERE k."templateId" = src."templateId"
        AND k."procedureCode" = src.source_code
      ORDER BY
        (k.nights = src.nights) DESC,
        (k.nights <= src.nights) DESC,
        CASE WHEN k.nights <= src.nights THEN k.nights END DESC NULLS LAST,
        k.nights ASC
      LIMIT 1
    ) AS knot_qty
  FROM src
)
SELECT
  instance_id,
  "episodeId",
  "roomNumber",
  "programCode",
  source_code,
  nights,
  source_total,
  source_used,
  xfer_total,
  knot_qty,
  source_total + xfer_total AS source_plus_xfer
FROM picked
WHERE knot_qty IS NOT NULL
  AND source_total + xfer_total > knot_qty
ORDER BY "programCode", source_code;
```

Not SHIPPED — UAT open (`era-clinic/doc/UAT-SMOKE.md` § CLI-57).

## Amendment 2026-10-22 — procedure list is a block checkbox (SCREEN)

The left menu and the package-tab quota bars list a balance only when that code is in the course entitlement snapshot, `showInProcedures` is true, and fulfillment is `PROCEDURE_ORDER` (labs and visits stay on the diagnostics modal), ordered by `procedureOrder`. A transferred remainder (`XFER-`) stays under **Əvəz edilmiş prosedurlar**. A balance left behind after a block left the template does not appear.

`+` and **Hamısı** follow the block's fulfillment: `PROCEDURE_ORDER` keeps the cabin planner and the physio form; `LAB_ORDER` creates a lab order for the in-quota quantity (one open order); quantity above that quota is a paid `LabOrder` awaiting payment (not a `ProcedureOrder` cheque row; see [clinic-paid-diagnostics-from-episode.md](./clinic-paid-diagnostics-from-episode.md)), and only when the lab has a catalog price. `VISIT` creates a visit line (paid overflow → unpaid `Visit`). Save rejects a code that is not on that list (`NOT_IN_PROCEDURES`). The assign list shows a block when the current template checkbox is on.

The quota-block editor shows the name, the checkbox, and a procedure-list order. The block code stays the stored key (`BLK-…` for a new block) and is not printed. Night-matrix `sortOrder` is unchanged.

Recalc deletes a dropped balance only when `quotaUsed` is 0 and no procedure, lab, or visit line stamps that code. Used leftovers stay in the database and stay off the screen. They are also off the SKU picker: Save and replace burn a block only when that balance is on the procedure list. A leftover `*_POOL` must not become `burnPoolCode`. Migration `20261022160000_block_show_in_procedures` backfills the flags from fulfillment and strips the nine removed `*_POOL` codes from snapshots and unused balances.

## Amendment 2026-11-01 — unseated package rows

A package `PROPOSED` row with no cabin still occupies that procedure code on its Baku day, so a second seat of the same code is refused. Rows unseated for a package refill, a masseur change, a stay recalculation, or a bath-calendar pin that do not receive a new cabin are deleted and the quota is synced. A manual move uses the same day block. The plan day chips list only seated rows. A package `PROPOSED` without a cabin is a separate "not seated" line with no clock.

## Amendment 2026-11-06 — a failed save leaves no draft on the plan

Saxla still inserts package rows before seating. If seating throws, those rows are deleted and any seat lifted for the refill is restored (`SCHEDULED`, cabin, allocations). The next Save deletes leftover unseated package drafts for the episode first, so a retry does not stack a minute-grid. Checkout-morning seating and a masseur reseat delete rows that stay unseated, including when seating throws. An empty anamnesis is a `misses` reason (`anamnesis`), not an uncaught error. An unexpected failure returns `PLACE_FAILED` with the error text and writes `package_assign_failed`. `INSTANTIATE_FAILED` keeps the original message. The plan no longer renders the unseated package list. Unpaid extras that do not seat are deleted the same way.

## Amendment 2026-11-02 — Saxla hour and a rejected bath day

A pinned procedure day is not abandoned on the first `day_full`, `same_day`, `no_staff`, or `closed` answer. Those answers step to the next slot on that civil day. The afternoon retry runs only after that pass still has nothing. A pin that is then moved keeps `physioFields.seatMiss` (rejected day, search clock, scanner reason, slot counts, landing day). The same snapshot is returned as `seatMisses` and written on the `package_assign` audit.

The first Save still asks for the start day and hour (default rounds up to the next **half hour** — see Amendment 2026-12-23 §1). A later Save does not reopen that dialog. Remembered `startHm` / `courseSearchHm` applies only on the **course start day** (`startYmd` / `startOn`, default today) — see Amendment 2026-12-24c. Audit keeps remembered `startHm` and today's clamped `searchHm` (legacy `startHour` / `searchHour` on `package_assign`, including commit).

## Amendment 2026-10-22 — unpaid extra route (SCREEN)

D8 “card only” is superseded for visibility. `Tenant.extraProcedureRoute` defaults to `PLAN_BEFORE_PAY`: the unpaid extra is seated, on the Plan tab and the guest sheet with its time and room, and on the nurse board as a red unpaid block. Check-in and QR stay closed until pay. `HOLD_UNTIL_PAY` hides the row until pay. See [clinic-extra-procedure-route.md](./clinic-extra-procedure-route.md). Amended 2026-10-25.

## Amendment 2026-11-24 — card layers, package-first, holes ask, load heat

See [clinic-package-assign-holes-and-card.md](./clinic-package-assign-holes-and-card.md) and [clinic-procedure-load-matrix.md](./clinic-procedure-load-matrix.md). Paid extras require zero package rem. Pre-Saxla holes dialog (continue/fresh). Card: stepper + gray seated total / blue Paketdən fact / red Əlavə (after Saxla = seated only). Procedure load heat on empty plan and flush under stay grid (`MODAL_FULL_FILL` visual near-fullscreen; heat cells `%`; four stay marks package / unpaid extra / paid extra / done; legends below).

## Amendment 2026-11-24 — Saxla outcome panel (misses + advice)

After package/extras Save, when any session fails to seat:

1. **Quota policy unchanged** — unseated package rows still return remaining; no ghost points on the stay grid.
2. **UI:** the heat strip under the stay grid (or empty-plan heat) is **replaced** by an outcome panel: `placed / requested`, grouped misses with human reason + short fix tip, click focuses the assign lane. **Show load** restores heat. Modal size is not increased.
3. Green toast lists only what placed; red miss toast is omitted while the panel is shown (avoids duplicate).
4. Checkout-morning ask and holes ask keep their existing dialogs; outcome panel is for post-Saxla misses after those gates.
5. **2026-12-02:** Checkout «Place» must seat held PROPOSED (incl. naftalan) on `endsOn` until 12:00 — day-series leftovers are not deleted before the ask. Package `placeProposedOnCheckoutMorning` and extras `placeHeldExtrasOnCheckoutMorning` both pin `endsOn` with `pinStrict`. Holes ask copy: continue = after last bath; fresh = replan from today with pause resetting rhythm. Assign lane order = `addedAt`.
6. **2026-12-03:** Stay grid (`StayDayGrid`) rows follow **package block order** (`balances.procedureOrder` / template sort — same as left menu). Marks carry `packageQuotaCode`. Within a block, first-mark / add order; paid/unpaid extras after all package blocks. Dashed horizontal line between blocks (and once before the first extra). Heat matrix order unchanged.

### Clinic debt (parked — not this wave)

| ID | Note |
|----|------|
| DEBT-ASSIGN-HEAT-CLICK | Heat cell click → pin → Saxla (series-safe) |
| DEBT-ASSIGN-HISTORY | Course event timeline; **not** for doctors (reception/admin/FO) |
| DEBT-ASSIGN-DISTRIBUTE | Course-level auto-qty distribute — future simple-package tenants only (Nafta needs per-SKU physio params) |
| DEBT-ASSIGN-REPLACE-PRICE | Tenant `replacePriceMode` (ignore / same-only / show-delta); Nafta default ignore |

## Amendment 2026-11-25 — FILL size + unpaid trash (D8)

Unified PackageAssign card:

1. **Size:** `MODAL_FULL_FILL_CLASS` + tight overlay (`p-2`) — visual near-fullscreen fill. Do not equate size with hotel `MODAL_FULL_CLASS` classname alone (`min-h-0` on the dialog base collapses FULL).
2. **Trash:** visible when the lane has an unlocked package row **or** unpaid extras (`extraDraft` / `PENDING_PAY` pending). Trash clears unpaid draft and cuts all pending for that code+regime (Saxla `removals`); unlocked package also goes through `pendingCancel`. Hidden only when there is nothing removable (no unlocked package and unpaid qty = 0) — locked package **with** unpaid still shows trash for the unpaid half. Paid not-COMPLETED reverse stays Extra tickets (D8). Stepper − still peels qty one-by-one.

## Amendment 2026-11-26 — regime key, Cancel draft, paid badge, done ring

1. **Regime fingerprint:** after dropping seating-only keys (`dayBlock`, `seatMiss`, `restYmds`, `bathSequence`) and null values, an empty physio object equals missing physio (`null` / `{}` / `{bathSequence:null}` → one card). Do not stamp `bathSequence: null` on write — omit the key.
2. **Cancel / discard:** gray close on the save-ask dialog **clears** package-assign draft keys (matches D2 Cancel discards). Do not persist draft on abandon. Keys `…:v2:…` / legacy `…:draft:` are wiped; qty is no longer written or restored (see 2026-12-02 no qty sessionStorage).
3. **Card (one ±):** stepper always shown; `N` is the editable working total before Saxla. Gray disc = seated total; blue Paketdən = package **fact** (not draft goal); red = unpaid; static amber = paid. No duplicate «Ödənilib: N» text.
4. **Stay marks:** money fill stays (package / unpaid / paid); **done** is a green ring overlay, not a green replace. Same-day package+extra: strongest money tone + tooltip lists both lanes.
5. **Money invariant:** unpaid extras must not remain `SCHEDULED` without `paidAt`. `repairUnpaidScheduledExtras` runs on package-assign snapshot and pending-extras list (flip to `PENDING_PAY`).

## Amendment 2026-11-26 — unified stay headcount (package + extras)

1. **One ceiling (tail free days):** for each procedure code, new seats need a free working day in the stay tail (today…checkout−1 **inclusive**). Past seats outside that tail do **not** burn future capacity. `staySeatMax` on the board is the working-day count of that tail; hard `maxStayGoalQty` allows `outsideHorizon + staySeatMax` only — soft checkout-morning is **not** baked into that hard helper (Sunday and clinic-closed checkout never soft-free). Card `+` goal uses `maxEditableStayGoalQty` = hard + at most one soft when calendar-eligible — see amendment 2026-12-04. Extras share the same per-code day-buckets — not a second full stay budget. **Unsaved** package goal above board fact and unpaid extra draft also occupy those buckets (`remainingStayAddsWithDraft`) so the unified `+` cannot double-dip (e.g. stepper 12 with only 2 free days left). Soft checkout +1 applies only while occupied ≤ tail size — once draft already overflowed the tail, checkout must not keep returning “1 free” forever (Naftalan extras spam).
2. **First paid +:** when package rem for the lane is exhausted, the next unified `+` asks confirm (“add as paid extra?”) once per code:regime for the modal session; Cancel leaves headcount unchanged. After OK, further `+` still obeys the shared stay ceiling.
3. **Server:** package Saxla, paid extras prescribe, and replace use `remainingUnifiedStayQty` — **OPEN and FIXED alike** = free day-buckets in the tail for that code. Only day-pinned statuses occupy a bucket (`SCHEDULED` / `CHECKED_IN` / `COMPLETED` / `NO_SHOW` / `PENDING_PAY`); **PROPOSED** does not (matches stay-plan marks). Saxla/replace/extras preflight may pass `includeCheckoutMorning: true` so leftovers can hold for the checkout-morning ask; the default board horizon still excludes the checkout civil day until the guest agrees. Multi-line extras accumulate against that remaining (same as package Saxla `usedInRequest`).
4. Units: `stay-seat-usage`, `stay-seat-cap-and-paid-extras` FIXED remaining case, `extras-assign-quota` multi-line STAY_QTY.

## Amendment 2026-12-29 — checkout civil day slot capacity (not one seat)

1. **Bug:** On the checkout civil day `staySeatMax` is 0 (tail ended yesterday). `remainingStayAdds` only granted a soft +1 when `stayWorkingDays > 0`, so paid «+» refused with «Свободных дней в хвосте: 0» while the server extras path with `includeCheckoutMorning: true` still allowed at most **one** day-bucket per code. Guests departing 12:00 needed multiple paid procedures that fit the morning window (rooms 303/503 class).
2. **Rule:** On the **checkout civil day only**, stay-add capacity = how many procedures of that code still fit **before departure** (default finish-by **12:00** Baku; earlier when `endsOn` stores a real clock on that day). Working day / Sunday / clinic-closed gates stay on `isCheckoutMorningSoftEligible`. After the cutoff, capacity is 0. Non-checkout days keep tail day-buckets + soft +1 unchanged.
3. **Single source:** `checkout-morning-stay-cap.pure` (`maxCheckoutMorningProcedureAdds`, `checkoutMorningGrossSlotMax`, `resolveCheckoutMorningDurationMin` fallback 30) + server `remainingCheckoutMorningSlotQty` + `stay-seat-usage` (`checkoutMorningSlotMax` / `checkoutDayOccupied`). UI reads `checkoutMorningStayCap` (`dayStartHour` / `slotMinutes` from tenant scheduling — not a client constant) and `procedureDurationMinByCode` from package-assign snapshot (refreshed from `GET /api/procedure-types` `durationMin`).
4. **Not limited to one mark per code** on checkout morning: existing checkout-day marks reduce slot budget only by count, not by blocking eligibility.
5. Units: `checkout-morning-stay-cap.spec.ts`, `stay-seat-cap-checkout-day.spec.ts`, `stay-seat-usage` checkout civil day case.

## Amendment 2026-12-04 — card + soft-aligned (no extra checkout hard day)

1. **Bug:** `bumpLanePlus` gated package goal with hard-only `maxStayGoalQty`. When every mark sat in the tail (`seatsInHorizon == staySeatMax`), soft morning could not raise goal (bath/paraffin stuck at 3) while SKUs with past-outside seats still reached 4 via `outside + tail` headroom — an outside lottery, not a physio privilege.
2. **Fix:** card goal ceiling = `maxEditableStayGoalQty` = hard `maxStayGoalQty` + **at most one** soft when `checkoutMorningFree`, `stayWorkingDays > 0`, and `seatsInHorizon ≤ stay` (marks not already past the hard tail). Hard helper stays soft-free (anti “7→9” fake hard day). Draft overflow anti-sticky remains `remainingStayAdds` / `refuseNoStayRoom`.
3. **Out of scope:** dropping `outside` from hard max (Fix B) — not this wave.
4. Units: `stay-seat-usage` (`maxEditableStayGoalQty`); UAT-SMOKE §6d.

## Amendment 2026-11-27 — after Saxla board = seated only; full miss audit

1. **No `preserveGoals`:** after Saxla (including partial misses), clear draft / laneTarget / session draft. Unseated qty must not reappear on the stepper or Paketdən disc. Outcome panel / toasts still list misses.
2. **Card discs:** gray = seated total (package fact + unpaid + paid); blue Paketdən = package **fact** only (not draft goal); red = unpaid extras. Stepper `−/+` remains the editable working total before the next Saxla and stays capped by stay days.
3. **Audit `package_assign`:** persist full `misses[]` (`procedureCode`, `procedureName`, `ymd`, `reason`, optional staff / hitAttemptCap) plus `missCount`. Bath-only `seatMisses` is not enough for ops forensics.
4. **Doctor feedback:** map `ANAMNESIS_REQUIRED` / complaint / diagnosis / care-team and `EPISODE_SCOPE` (care-team data scope 404) to clear i18n — not a bare “Episode not found”.

## Amendment 2026-11-30 — after Saxla reload package + paid extras

1. **`refreshBoard`:** after Saxla success (and replace / checkout-morning / partial adjust|package fail), reload package-assign **and** extras-prescribe (paid + unpaid pending) **before** parent `onSaved` (card-summary / plan). Package-only reload left paid rows off the modal table until close-reopen and made steppers look empty while the schedule was correct.
2. **Open:** clear stale paid/pending from a previous episode; cancel in-flight open loads when the modal closes or `episodeId` changes (`loadExtrasBoard({ alive })` must not apply after cancel).

## Amendment 2026-12-02 — locked card does not disable +

1. **`locked` / no movable:** package half cannot −/trash (sessions started, completed, past, or otherwise non-`PROPOSED|SCHEDULED`). It does **not** disable unified **+**.
2. **+ gate:** stay free days only (`lanePlusDisabled` ← `freeStayAddsForCode < 1`). While free > 0, + grows package rem first, then paid extras (same `bumpLanePlus` path). Selling extras must work without re-picking the left menu.
3. **− gate:** peel unpaid extras, or package goal/draft above kept (`laneMinusDisabled` uses `totalGoal > minusFloor` — not `pkgLocked` alone). At kept floor with unpaid=0, − stays frozen.
4. **First paid + confirm:** when rem is exhausted, the next + opens `packageAssignPaidConfirm*` once per `code:regime` for the modal session; Cancel leaves headcount unchanged. Already unpaid draft/pending or restoring a pending cut skips the ask.
5. Units: `package-assign-lane-trash` (`lanePlusDisabled` / `laneMinusDisabled` / `needsFirstPaidExtraConfirm`).

## Amendment 2026-12-02 — no fake stay length; no qty sessionStorage

1. **`staySeatMax`:** UI starts at **0** and uses `resolveStaySeatMax(payload)` (missing/invalid → 0). Do **not** invent a default of 40 working days before load — that unlocked false `+` headroom.
2. **sessionStorage:** package/extra **qty** draft is **not** restored on open/F5. Open wipes legacy `…:package-assign-draft:` / `…:v2:` keys. Draft lives in React memory for the open modal only; Saxla success / Cancel / clean close clear storage. Failed Saxla keeps in-memory draft for retry without writing storage.
3. **One + refuse:** `canAddOneStaySeat` / modal `refuseNoStayRoom` for package bump, leftover, extras, form, fill-all, catalog open, and **Əvəz et** submit/select — same stay-tail math for bath and physio (no SKU branch).
4. Units: `stay-seat-usage` (`resolveStaySeatMax`, `canAddOneStaySeat`, pre-load 0, overflow sticky soft +1, hard `maxStayGoalQty` without soft checkout; card ceiling `maxEditableStayGoalQty` — amendment 2026-12-04).

## Amendment 2026-12-02 — assign polish + stay/bath honesty

1. **No order-hint banner:** Saxla add-order № badge stays; do not show `saxlaLineOrderHint` above cards (it jumped the list on +).
2. **Omit day-block on assign UI:** cards, stay-grid subtitle, and cell tooltips use `omitDayBlock` / `stripAssignParamNoise` (guest print already omitted).
3. **Catalog locale names:** assign board prefers `loadCatalogDisplayNameMap` over template/snapshot Cyrillic; az falls back to Latin legacy/EN before RU.
4. **Weekday row:** stay grid (+ aligned load matrix) shows short weekday under day numbers (`stayWeekdayShort`).
5. **Saxla day-series:** stamp `physioFields.restYmds` from mode rest; treat checkout civil day as non-working for plan (no auto plant on departure morning).

## Amendment 2026-12-23 — Saxla start hour, seating budget, search perf

1. **First-save dialog clock:** `defaultSaxlaDialogStart` rounds **up** to the next **half hour** (14:00→14:30, 14:10→14:30, 14:30→15:00, 14:35→15:00). The classic start picker lists `:00` / `:30` steps. Before clinic open → that day opening; at/after clinic close → next **working** clinic day from `listClinicDays` (not a fixed 9–17 default). Audit persists `startHm` (+ legacy `startHour` / `startMinute`) and `searchHm`.
2. **Later saves:** `saxlaRepeatClock` uses remembered `startHm` as a lower bound. If it is still ahead today, search starts there; if it passed today, search starts at `max(remembered, half-hour-ceil(now))` (no past slots today; future course days keep the remembered time). Manual pick in the past on today is clamped the same way. Shared by classic `PackageAssignModal`, `PackageAssignV3Modal`, and extras prescribe on commit.
3. **Whole-save seating ceiling:** `Tenant.packageAssignSeatingBudgetMs` (10–120 s, default **60 s**). One wall-clock budget per Save; `placeConfirmedWithinSeatingBudget` retries only `hitAttemptCap` misses inside the same deadline. Not a fixed 20 s constant and not repeated 20 s passes. Configure under clinic Procedures settings (`packageAssignSeatingBudgetMs`).
4. **UI:** full-modal overlay stays «Идёт посадка процедур» for the whole HTTP save (countdown from `packageAssignSeatingBudgetMs`; `seatingContinued` is a server flag only, not a second overlay label). Block double-save; «Досадить» on the outcome panel. Timeout misses use `packageAssignMissSearchTimeout` (search did not finish), not “no places”.
5. **V3 commit:** new rows are `PROPOSED` then `placeConfirmedProcedures` assigns cabin/staff under the same budget; audit stores `startHour` / `searchHour` like classic Saxla.
6. **Search perf:** `CabinScanBag` caches clinic days, peak rules, placement allocations, group holds, and resource codes across chunks. Bench `place-confirmed-bag-cache.spec.ts`: nine ultraphonophoresis-style orders ~6 ms scan (synthetic, 2026-12-23).
7. **Bath-calendar / admin reseat:** `seatPinnedOrders` and each `placeOrPinOrders` call set one `seatingDeadlineMs` (or reuse `cabinBag.deadlineMs`) for every `placeConfirmedProcedures` pass in that invocation. `applyScheduleRecalc` and `applyReseatFuturePlan` compute one deadline per **apply** and pass it to both bath and non-bath `placeOrPinOrders` chunks — not a fresh budget per chunk or pass.

## Amendment 2026-12-12 — unplaced PROPOSED does not burn package quota

1. **One burn list.** Assign snapshot remaining and `openPackageQuota` / `remainingPackageQuotaCode` count `SCHEDULED`, `CHECKED_IN`, `COMPLETED`, `NO_SHOW` only (`PACKAGE_QUOTA_BURN_STATUSES`, same as entitlement usage). An in-package `PROPOSED` row (including a `same_day` / checkout-morning hold) stays on the order for occupancy and the checkout question, and does **not** reduce remaining. The outcome hint that unseated sessions returned to quota matches that number.
2. **Shared block, including a hidden one.** A SKU with no own remaining still burns a `ProgramTemplateBlockMember` block that lists it, even when that block is off the procedure menu. The menu stays filtered by `assignable`. Save may burn that hidden membership; a block that does not list the SKU still returns `NOT_IN_PROCEDURES`.
3. **No silent paid split.** Add and an open form that asks for more than remaining cap the package quantity and ask before the overflow becomes a paid extra (`packageAssignPaidOverflowBody`). The stepper stays on the package while `goal < fact + remaining`.
4. **`QUOTA_REMAINING` is actionable.** `POST …/extras-prescribe` (and paid diagnostics) 409 includes `procedureCode`, `procedureName`, `quotaCode`, `remaining`, `quotaTotal`, and `quotaLines` when more than one line still has package quota. az/ru/en name the procedure and the remaining count. A rejected paid draft is removed; up to `remaining` moves back onto the package draft.
5. **Checkout morning.** `placeProposedOnCheckoutMorning` seats only as many held rows as `quotaTotal − burned` still allows and drops the rest.
6. Units: `package-quota-remaining`, `extras-assign-quota`. Not SHIPPED — no field UAT. AC-CLI-ASSIGN stays 🟡.

## Amendment 2026-12-13 — one commit, episode lock, unplaced not stored

1. **Commit.** `POST /api/sanatorium/episodes/:id/package-assign/commit` accepts adjust, package lines, `staffPrefs`, and extras add/remove. `commitPackageAssign` runs them in one `prisma.$transaction` with `pg_advisory_xact_lock` on the episode id and `SELECT … FOR UPDATE` on `ClinicalEpisode`. Validations (labs/visits, masseur skill, cabin sex, quota, stay qty) run before writes. Any error rolls the transaction back. The older `package-assign`, `adjust`, `replace`, and `extras-prescribe` routes stay and take the same lock when they write.
2. **Unplaced is not a row.** A session with no cabin, masseur, or time is deleted before commit and returned in `unplaced[]` with a reason. The modal shows that list (az/ru/en). Checkout-morning holds (`no_slot` / `no_day` / `same_day` / `day_full` on a timed row) are still stored as `PROPOSED` so the existing ask can place them. A cabin-sex miss is still 409 `CABIN_SEX`. A failed Save writes nothing, so the in-memory draft (amendment 2026-12-02) is still the right retry.
3. **Open is read-only.** The modal no longer posts `releaseUnseated` when it opens, and Save no longer deletes every in-package `PROPOSED` with a null cabin. Only leftovers of this Save are dropped. Old hanging FIXED in-package `PROPOSED` rows with no cabin and a date before today are removed by `era-clinic/scripts/purge-unseated-package-proposed.ts` (`PURGE_UNSEATED_PACKAGE_PROPOSED=1`). Do not run that script on production from CI.
4. **Quota.** Remaining is checked under the episode lock. `tryConsumePackageQuota` increments `quotaUsed` only when `quotaUsed + qty <= quotaTotal`. The end of the transaction still syncs `quotaUsed` from the burn count. Two commits on one episode cannot both take the last unit.
5. **Masseur.** Resolves the 2026-10-19 sentence that reseated reception-moved rows. `manuallyAdjusted` and sessions before today (Asia/Baku) stay. A miss keeps the old masseur and the old slot. `unmoved[]` is shown as an alert.
6. **Extras.** Removals run after preflight in the same transaction. Lab and visit removals require `orderIds` (no tail slice). A fault on a later line rolls back earlier lines, including `HOLD_UNTIL_PAY` (`PENDING_PAY` does not remain).
7. **Modal cuts.** `pendingCut` / `pendingCancel` clear only after the commit succeeds (`packageAssignDraftAfterCommit`). A failed Save does not apply a cut twice on retry.
8. **Replace and adjust.** See the 2026-09-04 rows above, updated for this amendment.
9. **Tests.** Postgres: `era-clinic/src/__tests__/integration/package-assign-atomic.integration.spec.ts`. Clinic migration history cannot bootstrap an empty database (the first SQL alters `PatientRef`). The integration setup applies a baseline generated from `schema.prisma`, stamps the migration folders, then runs `prisma migrate deploy`. Not SHIPPED. AC-CLI-ASSIGN stays 🟡. No field UAT.

## Amendment 2026-12-14 — money and card integrity

1. **Stay shorten.** `cancelFutureScheduledPastEnd` still cancels in-package `SCHEDULED` rows after the new checkout (`stay_shortened`). A paid extra (`inPackage=false`, `paidAt` or `paymentReceiptRef`, not `PENDING_PAY`) is not dropped silently: it goes through `cancelPaidExtraWithFolioReverse` (negative hotel room charge when `reservationId` is set; local open bill lines drop; a sole-line local PAID receipt is voided). Unpaid extras (`PENDING_PAY`) are cancelled and taken off the open bill. Audit: `STAY_SHORTENED_CANCEL`, `EXTRA_FOLIO_REVERSE`, `STAY_SHORTENED_UNPAID`. Same episode transaction.
2. **Pending extra delete.** `DELETE …/extras-prescribe` checks the order belongs to the URL episode and the request tenant. A foreign episode is 404 `EPISODE_MISMATCH` and the row stays. The cancel writes `cancelledByUserId`, `cancelReason=pending_extra_cancel`, and `EXTRA_PENDING_CANCEL`. An open bill line for that order is removed.
3. **One burn count.** `packageQuotaStatusSets` / `countEntitlementUsage` is the remaining number for the card, `quotaUsed` sync, and billing. `noShowBurnsQuota !== false` counts `NO_SHOW` (default on). OPEN `SCHEDULED` still does not burn, so the card and billing show the same remaining. Save still refuses a second live seat when `inCirculation + consumed` would pass `quotaTotal` (two commits cannot oversell). *(Superseded for the card by the 2026-12-15 amendment below: the card now shows remaining by live seats, like Save; billing is unchanged.)* `cancelExcess` locks `COMPLETED`, `CHECKED_IN`, and `NO_SHOW` only when the switch is on.
4. **Start yesterday.** The first save of an empty course may start yesterday (Asia/Baku). Those seated rows are completed with `completeProcedureOrder` (`allowScheduled`) before the open-attendance compact moves them onto today: quota burn, TTK consumables, `bonusEligible` (false while `amountNet` is 0), `completedByUserId`, and `PROCEDURE_COMPLETE` audit. No direct status update.
5. **GET does not write.** Lab stamp/heal, stray bath fold, and unpaid `SCHEDULED` → `PENDING_PAY` repair run in `reconcilePackageAssignCard` at the start of commit (under the episode lock), not in `getPackageAssignSnapshot`.
6. **Bath transfer.** `transferBathQuota` takes the episode lock, decrements `quotaTotal` only when the unused floor still holds, and inserts the destination line with `ON CONFLICT` add. It writes no `PatientContraindication` (amendment 2026-12-15); the reason is kept on `ProgramQuotaTransfer` only. **2026-12-16:** the same lock also caps the move at `knotTotal − netTransferredOut`. Recalc keeps those transferred units off the source line (`applyQuotaRecalc` with the net from `ProgramQuotaTransfer`); XFER lines stay.
7. **Receipt number.** `payAndScheduleExtras` allocates `ClinicReceiptSeq` only after every line has passed validation, inside the charge transaction. A batch that rejects every line does not take a number. `payDiagnosticsExtras` allocates after the mixed-patient check.
8. **Tests.** Postgres: `package-assign-integrity.integration.spec.ts`. Units: `package-quota-remaining`. Not SHIPPED. AC-CLI-ASSIGN stays 🟡. No field UAT. No schema change.

## Amendment 2026-12-14 — clinical safety, validation, i18n (PR C)

Stacked on the money amendment above. Not SHIPPED. AC-CLI-ASSIGN stays 🟡. No field UAT. No schema change.

1. **Contraindications on the live path.** `PatientContraindication` for the episode is checked in `applyAssignLineGuards` before `reconcilePackageAssignCard`, before extras purge, and before any create. The same predicate (`procedureBodyPartBlocked` / `contraindicatedBodyParts` in `contraindication-guard.ts`) is what the substitution service uses. A hit is 409 `CONTRAINDICATED` and the transaction writes nothing, unless the save carries `contraindicationOverride: { reason }` and the authenticated user holds `api:contraindication.override`. Match is the procedure type's body part, or any coarse body part of a selected site. `FULL_BODY` blocks only a `FULL_BODY` part, not every local zone. The manual path does **not** substitute and does **not** skip. `ProcedureSubstitutionRule` stays on the autoplanner only. `expandProposedSlots` was unused (`buildProposedPlan` is a no-op) and is removed.

   **Chief-doctor override (2026-12-14).** There is no system role named chief doctor. `ensureSystemClinicRoles` creates custom role `CHIEF_DOCTOR` when the org has none: doctor defaults, `scope:episodes.all`, `screen:patients`, and `api:contraindication.override`. `CLINIC_ADMIN` receives the same key from the catalog (version 8 fills an existing admin matrix). `DOCTOR` does not. SatAdmin can grant or remove the key on `/admin/access`. The client flag is not trusted: the controller builds the override from `session.sub` and `hasClinicPermissionBypass` (org owner and platform super-admin only). The domain then re-reads `permissionsForUser`. One reason covers the whole save (commit, package assign, extras, replace) because the card is one decision; each matched line gets its own `SatelliteAuditLog` row, action `CONTRAINDICATION_OVERRIDE`, entity the episode, `changesJson` holding patient, procedure, body parts, contraindication ids, and the trimmed reason. Reason under 10 characters is 400 `CONTRAINDICATION_OVERRIDE_REASON_REQUIRED`. A user without the permission is 403 `CONTRAINDICATION_OVERRIDE_FORBIDDEN` and nothing is written. The audit insert is inside the episode transaction, so a later line failure removes it. No new table. The card shows «Назначить под ответственность главврача» only when `/api/auth/me` lists the permission.
2. **`ProcedureType.active`.** A new package line or extra for `active=false` is 409 `PROCEDURE_INACTIVE`. The left-menu `+` for that balance line is disabled. Pool and alias pickers omit inactive members. An order that was created while the type was active still appears on the card and still completes through `completeProcedureOrder`. Completion does not re-check `active`.
3. **Sites and physio.** `siteIds` must be this tenant's `PhysioSite` rows (`SITE_UNKNOWN` for a missing or foreign id, `SITE_INACTIVE`, `SITE_NOT_ALLOWED` when `allowedSiteCodes` is non-empty and the code is absent, bath-fill chips excepted as on PATCH). `siteApplyMode` matters only with two or more sites; **2026-12-15 hotfix:** with fewer than two sites a sent `siteApplyMode` (`TURN`/`TOGETHER`, e.g. the naftalan bath or a mode left after deselecting zones) is ignored and normalized to `null`, not refused as `SITE_APPLY_MODE`; omitted with two or more becomes `TOGETHER`; `forceSiteTogether` plus client `TURN` is `SITE_APPLY_MODE`. Laterality uses the existing catalog check (`SITE_LATERALITY`). Client `physioFields` are not stored as sent. `seatMiss` and `restYmds` are dropped. Any other key that is not in the physio field whitelist is 400 `PHYSIO_FIELDS` and nothing is written. A known field the procedure type does not allow is the same refusal. `dayBlock` is kept only when the type allows `DAY_BLOCK`; otherwise the server stamps the tenant default bath mode. `bodyPart` is recomputed from the sites, else the type default. **Replace** of an already stored order sets `preserveStoredPhysio` inside the server (the HTTP schemas do not accept that flag) so a previously stored non-catalog key such as a legacy note field can still be copied. Server bookkeeping keys are still dropped on that copy.
4. **Error text.** `assignSaveMessage` maps each `PackageAssignError` code through `packageAssignErrorKey` to a `patientCard` string in az, ru, and en. `QUOTA_REMAINING`, `STAY_QTY_EXCEEDED`, and `NO_CABIN` stay on their existing formatters (the map returns null for those three). `CONTRAINDICATED` fills `{part}`. `TOO_MANY_LINES` fills `{max}`.
5. **Draft merge.** Two rows of the same regime keep both notes when the notes differ (joined by a newline). An empty note does not erase the other. The note is not part of the regime fingerprint.
6. **Replace errors.** `submitReplace` shows the failed toast when the response is not JSON (including 502). It does not fail silently.
7. **Start day.** Yesterday remains legal only on the first save of a course with no seated rows (`SCHEDULED` / `CHECKED_IN` / `COMPLETED` / `NO_SHOW`), and those rows are still completed as in the money amendment. A start before yesterday is 400 `START_BEFORE_YESTERDAY`. Yesterday when the course already has a seated row is 400 `START_NOT_EMPTY`. The server does not snap either case to today. The date picker shows the same texts and does not change the date.
8. **Line cap.** One save accepts at most **40** lines (`MAX_PACKAGE_ASSIGN_LINES`, 400 `TOO_MANY_LINES`), counted as package lines plus extra lines on commit, and again on each write path. A Nafta card is one row per regime and stays under 30 procedure rows plus one extras batch. 40 rejects a runaway client before seating. The HTTP commit schema already capped each array at 40; the domain cap is the sum, so 30 + 30 is refused.
9. **Extra price.** The assign card and `prescribeExtras` use the catalog price (`catalogUnitPrice`: `listAmount` when set, else `amount`). A missing or zero catalog price is 409 `PRICE_MISSING` and nothing is written. The card shows an em dash, not 25 AZN. `DEFAULT_OVER_QUOTA_AZN` still applies to the other paid lanes in knots point 21 (procedures, labs, intake). It is not the extras assign price.
10. **Tests.** Postgres: `package-assign-safety.integration.spec.ts` (contraindication, inactive plus completion, foreign and disallowed site, forged physio, 41 lines, start before yesterday, missing catalog price). Units: `package-assign-safety.spec.ts` (every mapped code has az/ru/en text, `mergeDraft` notes, inactive pool member, contraindication predicate). The atomic and integrity suites stay green. Not SHIPPED.

## Amendment 2026-12-15 — quota transfer writes no contraindication (hotfix)

Case: Valeriy (P-002809, room 303). Staff pressed **Əvəz et** on paraffin (11 sessions to magnetotherapy, reason «əks göstəriş»). `transferBathQuota` also wrote a `PatientContraindication` `FULL_BODY` with that reason. Since #120 (2026-12-14) `applyAssignLineGuards` reads contraindications, so the naftalan bath (body part `FULL_BODY`) was refused with 409 `CONTRAINDICATED` — a red toast for a doctor, the chief-doctor override dialog for a super-admin. Undoing the transfer did not help: `returnTransferQuota` never removed the row.

Owner decision (2026-12-15): replacing a procedure is not a clinical contraindication. A quota transfer **must not** create a `PatientContraindication`. The reason (≥7 chars) stays on `ProgramQuotaTransfer` and in the Əvəz et info line. A doctor records a contraindication explicitly and separately (patient contraindication UI/API, `patient.service.ts`). The response keeps `contraindicationId` for compatibility and it is always `null`. The contraindication guard, its override, and the audit are unchanged. No data migration in code: the legacy auto-created rows (10 on prod on 2026-12-15) are removed by ops separately after owner approval.

Tests: `package-assign-integrity.integration.spec.ts` (parallel transfers keep quota and create no contraindication), `transfer-no-contraindication.spec.ts` (unit, the transfer module no longer touches `patientContraindication`).

## Amendment 2026-12-15 — package card remaining counts live seats (hotfix)

The procedure card remaining («Qalıq») must equal what Save can still place. For procedure and bath-transfer balances, `getPackageAssignSnapshot` returns `remaining = packageCardRemainingByLiveSeats` = min(burn remaining from `countEntitlementUsage`, `quotaTotal` − (`inCirculation` + `consumed`)). An unmarked OPEN `SCHEDULED` row holds a place on the card, and a `CANCELLED` row does not. The Save check in `assignPackageProcedures` calls the same helper, so the two cannot diverge; its result is unchanged. Billing burn and charging, and `quotaUsed` sync, still follow `packageQuotaStatusSets`: OPEN burns only on CHECKED_IN / COMPLETED / NO_SHOW. Lab / visit study balances keep the burn remaining. Reason: case 1004 showed 10 on the card while Save refused with `QUOTA_EXCEEDED`, because 10 unmarked OPEN rows held seats. Unit: `era-clinic/__tests__/package-quota-remaining.spec.ts`. No schema change. Not SHIPPED. AC-CLI-ASSIGN stays 🟡.

## Amendment 2026-12-15 — ambulatory walk-in extras are not refused by zero stay days (hotfix)

An ambulatory `WALK_IN` has no `ProgramInstance` by design (see `clinic-course-without-room`), so the extras «+» opens this modal on a no-program snapshot. Both no-program returns of `getPackageAssignSnapshot` (`NO_PROGRAM_CODE` and the `NO_PROGRAM` / gate reasons) used to return a hard-coded `staySeatMax: 0`, and `refuseNoStayRoom` then refused every extra on the client («Quyruqda boş günlər: 0») before any request was sent. They now return `countRemainingStayWorkingDays(episodeId)`: working days today … day before `plannedEndsOn` (the `ProgramInstance.endsOn ?? plannedEndsOn` fallback of the server extras path). No `plannedEndsOn`, or one in the past, stays 0. `NO_PROGRAM_CODE` is not a clinical lock, so extras still post through the existing `package-assign/commit` `extras` block; the package lines stay blocked. Server extras checks and billing are unchanged. Unit: `era-clinic/__tests__/walkin-no-program-stay-seat.spec.ts`. No schema change. Stays SCREEN; AC-CLI-ASSIGN stays 🟡.

## Amendment 2026-12-16 — per-day miss reasons (bug 501)

A package session that does not seat returns one verdict for every civil day the search checked (`days[]`: `ymd` + reason code). The doctor-facing list is that per-day text (az/ru/en), not one rolled-up phrase and not the last checked day alone. `reason` on the miss stays only so checkout-morning classification (`no_slot` / `no_day` / `same_day` / `day_full`) is unchanged.

## Amendment 2027-01-01 — checkout-morning ask for cabin_busy / patient_rest / staff_busy

When the pre-checkout planner cannot seat a FIXED package row or paid extra for any placement reason (including `cabin_busy`, `patient_rest`, and `staff_busy`), not only horizon codes `no_slot` / `no_day` / `same_day` / `day_full`, the server keeps `PROPOSED` with `cancelReason = await_checkout_morning` and the modal asks the same checkout-morning question. Budget-cap (`hitAttemptCap`) and OPEN scheduling still drop without ask. Classification is single-sourced in `checkout-morning-hold.pure` (`isCheckoutMorningHoldMiss`); UI `isPackageAssignNoonHold` and server hold logic both use it. Accept seats checkout morning via existing pin; decline deletes held drafts as before.

1. **same_day.** `orderOccupiesSameDay`: a `PROPOSED` row with no cabin does not occupy the day. A seated row (including `PROPOSED` that already has a cabin, `SCHEDULED`, `NO_SHOW`) still does. Block caps and rest still load those holds. `same_day` is checked before `day_full` on a candidate slot.
2. **day_full detail.** The verdict may carry `block`, `limit`, `used`, and the codes already seated in that block. On cabin/staff/`no_slot` misses it may also carry `cabinFree` and `staffFree` (Baku `HH:MM–HH:MM` ranges for that `ymd`, capacity/staff-calendar gaps from the same occupancy the scan used).
3. **Audit.** `POST …/package-assign/commit` writes `package_assign` with `missCount` and `misses[]` (including `days`), same shape as the older package-assign route (`packageAssignAuditPayload`).
4. **Old modal.** The unplaced notice, outcome panel, and miss toast render `packageAssignDayLine` per day. A `day_full` day with block data uses `packageAssignMissDayFullDetail`. No new modal.
5. **Tests.** `__tests__/procedure-slot-scan.spec.ts` (bug 501 days, PROPOSED hold, day_full detail), `__tests__/guest-day-occupancy.spec.ts`, `__tests__/package-assign-seat-settle.spec.ts`, `__tests__/package-assign-miss-reason.spec.ts`, `__tests__/package-assign-audit-misses.spec.ts`. No schema change. Not SHIPPED. AC-CLI-ASSIGN stays 🟡. No field UAT.

## Amendment 2026-12-23 — permanent unseated footer (bug 501 closeout)

After Saxla, both `PackageAssignModal` and `PackageAssignV3Modal` keep a **sticky bottom** `PackageAssignUnseatedLedger` for every miss returned on the last save (seat misses plus package-unplaced rows). Each line is procedure + qty when needed + per-day reasons with full `DD.MM.YYYY` dates (`assignDayLabelFull`), the localized reason, and when present `cabinFree` / `staffFree` window text from `days[]` (stored on commit audit too). There is no manual-place button on that block. `same_day` in copy applies only when that code is actually seated on that day.

## Amendment 2026-12-24 — unseated ledger copy and session merge

1. **Count.** `PackageAssignUnseatedLedger` always shows how many sessions failed to seat for that SKU (`packageAssignUnplacedSessionCount`), including a single miss (`qty === 1`).
2. **Titles.** Procedure names in the footer use the active-locale catalog map (`balances` / `procedure-types` / v3 `catalog`), not the raw order label from seating.
3. **Merge.** Repeated Saxla while the modal stays open merges misses by `procedureCode`: a save replaces misses only for procedures touched on that save; untouched unseated rows stay until seated or the modal closes.
4. **Day reasons.** `procedure-slot-scan` rolls up `patient_rest` and `rest_before_close` separately from generic `rule`; `rest_before_close` covers mandatory guest rest after the previous slot when no time remains before civil close on a short day.
5. **Tests.** `__tests__/package-assign-unseated-ledger.spec.ts`, `procedure-slot-scan.spec.ts` (rest rollup). AC-CLI-ASSIGN stays 🟡.

## Amendment 2026-12-24b — unseated ledger rollup and seated card count

1. **Ledger collapse.** `collapseUnseatedLedgerMisses` merges identical footer rows (same SKU + reason + day verdict signature) into one line with summed qty (`5 × …`). Course-wide rollups without per-day `days[]` hide misleading horizon-tail `ymd` (`lastYmd`); copy uses `packageAssignUnplacedCourseScope` (“kurs üzrə” / ru / en).
2. **Card count.** `PackageAssignedAgg.seatedQty` and the gray circle on a procedure card count only seated rows (`resourceId` set or status past `PROPOSED`), not in-package `PROPOSED` without a cabin. Classic modal: gray circle and blue package line use `seatedQty`; v3 middle column uses the same rule in `countOf`.
3. **Tests.** `package-assign-unseated-ledger.spec.ts`, `cli57-package-assign.spec.ts` (`packageAssignOrderSeatedOnPlan`). AC-CLI-ASSIGN stays 🟡.

## Amendment 2026-12-24c — `startHm` only on course start day

1. **Scope.** Remembered Saxla clock (`startHm` / `courseSearchHm` / `rememberedStartHm`) limits search **only** on `startYmd` (`startOn` from the dialog, else `todayYmd`). The UI still stores the hour for the next assign; it does not carry to later civil days.
2. **First day.** On `ymd === startYmd`: search from `max(open, startHm)` when `startYmd > todayYmd`; on today `max(now, open, startHm)` (grid-snapped). When `startHm` is at/past that day's civil close (short Saturday), that day has no slots; scanning continues on the next working day from `dayOpen`.
3. **Later days.** On `ymd > startYmd` every working day (incl. short Saturday) opens at `dayOpen` only (never in the past on today).
4. **V2.** `procedure-slot-scan` (`courseDaySearchStart`, `courseStartYmd` on `scanProcedureSlots` / `CabinScanBag`); classic commit and extras pass `courseStartYmd`.
5. **V3.** `V3PlanInput.courseStartYmd`; `v3SearchFloorHm` floors with remembered hm only when `ymd === courseStartYmd`, else `windows[0]`.
6. **Tests.** `procedure-slot-scan.spec.ts` (`courseDaySearchStart`, `courseStartYmd` scan), `package-assign-v3-plan.spec.ts` (`v3SearchFloorHm`). AC-CLI-ASSIGN stays 🟡.

## Amendment 2026-12-29 — placed-later warning (successful seat after skipped days)

When the scan seats on a civil day **after** `searchFrom`, commit returns `placedLaterWarnings[]` (`code`, `name`, `placedAt`, `skippedDays[]` with consecutive-day compression). Reasons reuse scan rollup codes where applicable; `outside_hours` on skipped days is a **display-only** annotation on top of master placement (duty posted but scan never reached staff, or Saxla after civil close). Scan loop placement matches master; skipped-day rows come from scan accrual only (no second `attachFreeWindows` pass on success). Regression: `placement-scan-parity.spec.ts` vs `placement-scan-parity.expected.json` (generated from master scan). `package_assign` audit stores the same array. `PackageAssignModal` and `PackageAssignV3Modal` show a non-blocking yellow `showWarning` after a successful Saxla (unseated ledger unchanged for full misses). `assignPackageMenuLines` propagates the same field. Placement choice is unchanged.

## Amendment 2026-12-23 — free cabin/staff windows on miss days (bug 501 closeout)

1. **Scan.** After seating, each `days[]` row may include `cabinFree` and `staffFree` string arrays (`HH:MM–HH:MM`, Asia/Baku on that `ymd`). They come from `dayFreeResourceWindows` on the same allocations/staff pool the scan used (not a wider search; seating budget unchanged).
2. **UI.** `formatAssignDayVerdicts` appends localized cabin/staff window lines; `PackageAssignUnseatedLedger` on classic and v3 uses that formatter (no manual-place control).
3. **Audit.** `packageAssignAuditPayload` persists the arrays on `misses[].days` and unplaced `days`.
4. **Tests.** `procedure-slot-scan.spec.ts` (bug 501 windows), `package-assign-audit-misses.spec.ts`. AC-CLI-ASSIGN stays 🟡.

## Amendment 2026-12-17 — physio field gate and stored columns

The assign modals build the doctor form from `inferPhysioTypeGate(code, name)`. The write path used to allow `physioFields` and laterality only when `ProcedureType.physioOrderFields` already listed the code. A production row for `SVC-4-KAMERALI-HIDROQALVANIZASIYA` still had `{LATERALITY}` after the gate started requiring `SUBSTANCE_OR_ADDITIVE`, so Save returned 400 `PHYSIO_FIELDS` for the field the form had just rendered.

1. **Effective fields.** `effectivePhysioOrderFields` is the allowlist for package assign, extras, and procedure-order PATCH. It is the stored `physioOrderFields` plus every code `inferPhysioTypeGate` returns for that code and name. A SatAdmin extra that the gate does not infer stays allowed. An unknown stored token is ignored. `substanceId` and `substanceText` are both `SUBSTANCE_OR_ADDITIVE` (`substanceText` is free text and is not a catalog id). A key that is not a physio field, or a known field outside that union, is still 400 `PHYSIO_FIELDS`.
2. **Laterality.** `assertLateralityAllowed` uses the same union. Laterality is refused with `SITE_LATERALITY` when the union does not include `LATERALITY`, and when the chosen site has `laterality=false`. A stale `{LATERALITY}` row still accepts laterality, because that stored code is an extra on top of the gate.
3. **DAY_BLOCK.** A client `dayBlock` is kept only when the union includes `DAY_BLOCK`. A naftalan bath whose stored list omitted `DAY_BLOCK` still keeps `5`. Four-chamber galvanization does not include `DAY_BLOCK`, so a client value is dropped and the server stamps the tenant default bath mode, as before. An invalid block value, when the union allows the field, is 400 `PHYSIO_FIELDS`. A SatAdmin `DAY_BLOCK` on a type the gate does not mark (paraffin) is kept.
4. **Sites.** A non-empty `allowedSiteCodes` is that stored list plus `inferPhysioTypeGate(...).allowedSiteCodes`. A chip the form draws from the gate is not `SITE_NOT_ALLOWED` because the row lagged. An empty stored list stays unrestricted (legacy pre-seed). Bath-fill chips on a hidden naftalan picker stay allowed. `ensurePlanningDefaults` does not write these columns. `seed-physio-catalog` still replaces them with the live gate.
5. **Tests.** `__tests__/assign-line-guard.spec.ts`, `__tests__/physio-order-fields.spec.ts`, Postgres `src/__tests__/integration/package-assign-safety.integration.spec.ts`. No schema change. Not SHIPPED. AC-CLI-ASSIGN stays 🟡. No field UAT.

## Amendment 2026-12-25 — package balance «+» always opens add form

1. **Balance row `+` (Paket qalığı).** The blue `+` on every balance line (pool/group such as `SVC-FIZIO` and concrete SKUs such as `SVC-VANNA`) always opens the selection/add form (`openForm` / pool picker). It never increments an assigned lane silently (regression after PR #198 `plusFromBalance`).
2. **Form submit merge.** When the doctor confirms a procedure that is already on the assigned table, qty merges into that existing lane instead of spawning a second card: exact `procedureCode` + menu quota + regime fingerprint first; when only one assigned lane exists for that SKU and quota, merge there (room 903 bath — no spurious second card for a different zone chip).
3. **Stay ceiling.** Merged adds use the same `maxGoalForCode` / `refuseNoStayRoom` path as unified lane `+` (`bumpLanePlus`), not an unbounded goal bump.
4. **V3 parity.** `PackageAssignV3Modal` balance `+` opens the procedure form or inline pool picker; single-SKU pick from a pool opens the form. Fill-all on a pool still bulk-sets target; assigned rows already merge per code in `setTarget`.
5. **Tests.** `__tests__/package-assign-form-merge.spec.ts`. AC-CLI-ASSIGN stays 🟡.

