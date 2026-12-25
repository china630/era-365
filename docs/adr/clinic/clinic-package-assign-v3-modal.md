# Clinic — package assign v3 window

## Status

Accepted, 2026-12-16. Amended 2026-12-20: clinic staff who can open the old `+` can open this window. Not SHIPPED / not Pilot. The previous window stays.

## Decision

A red `+` beside the old `+` opens `PackageAssignV3Modal` for the same staff who can open the old assign window. The red button uses the danger token, with `title` and `aria-label` from `packageAssignOpenNewModal`. The window is the same full-screen three-column shell as the current modal (`MODAL_FULL_FILL_CLASS`). The left column matches the production assign window: package balance rows (`GET …/package-assign`) with replace, return, add-all, and add-one, then a department accordion of extra procedures from `GET /api/procedure-types`. Zones come from `GET /api/physio-catalog`. Replace and return call the existing transfer routes, then the v3 preview places the SKU. The middle column is a compact row per procedure (name and stepper only; zone, time, cabin, and note stay on the click form). Every assigned card has one gray stepper for the total. The border is blue for package-only, gray for mixed, and red for paid-only. A short line under the name shows the package count, the extra count with unit × count, or both. Plus adds a paid seat when the package quota is full. A stay dot is always clickable. Hover waits 380ms and shows a pointer-events-none card. The click opens a 440px card over the table: past or started seats are read-only; a future unstarted seat edits zones, note, scope, and reason. Move slot stays collapsed and is shown only to a platform super-admin, `api:contraindication.override`, or `api:procedures.fo_manager`. Storno stays on a paid seat with `api:procedures.issue_ticket.write`. The seat card is a nested `ModalShell` (`max-w-[440px]`). Its footer uses the modal footer tokens: outline for close and cancel, the primary footer button for apply, and the danger button for delete and storno. The amount line sits under the chip list, outside the scroll. Day cells are 26px squares (23 stay slots, the same width formula as the production stay grid) so the balance and assigned columns keep the width. Dashed lines separate procedure blocks in that table. Unplaced days stay under the cards. The right column is one table: stay dots and the procedure-load percents share the label column and the day columns from `GET /api/sanatorium/procedure-load`. The session form labels the date dropdown with the day key, not the board title. Block titles come from the locale catalog, not the raw kind code. The footer cancel label is the locale string.

- One stepper per procedure sets the package count. Paid seats are a separate red count. A full package day is not turned into a paid seat by the stepper.
- Empty future cells take a click. A dot opens move, delete, or, for a paid dot, reverse-with-refund.
- Reverse calls the existing extra-reverse path and still requires `api:procedures.issue_ticket.write`. The reason (at least 7 characters) is stored on `PROCEDURE_PAID_STORNO`. The existing reverse route is unchanged.
- Unplaced days stay on screen only while the window is open. Each day has its own paid button, plus one button for every such day, plus “continue free” (disabled when no later legal day exists).
- Super-admin reschedule on the episode card lists only days and times `legalMoveTargets` accepts, and saves through v3 commit. Other roles keep the existing picker. The old reschedule route is unchanged.
- Zone edit from the dot stays on `v3/session-params` (PR-4). A partial regime from this window would clear apply mode, so this window does not send one.

## Amendment 2026-12-24 — unseated footer parity

`PackageAssignUnseatedLedger` matches the classic modal (2026-12-24 assign ADR): localized catalog procedure names, single-session count label, merge of unseated misses across repeated Saxla in one open window, and `rest_before_close` day copy from `procedure-slot-scan`.

## Amendment 2026-12-24b — ledger rollup, seated circle

Same rules as classic assign ADR 2026-12-24b: middle-column totals count seated dots only (`cabinId` or `time`); unseated footer uses collapsed ledger lines and course-scope copy without fake `lastYmd`.

## Amendment 2026-12-24c — start day only

Same as classic ADR 2026-12-24c: `courseStartYmd` on plan input and commit cabin bag; `v3SearchFloorHm` applies remembered hm only on that day; later days offer from `09:00` (first clinic window).

## Amendment 2026-12-25 — balance «+» opens form

Package balance **+** opens the procedure add form (or inline pool SKU list for block rows). It does not silently bump `setTarget`. A single pick from the pool list opens the form; fill-all still bulk-sets target. See classic assign ADR 2026-12-25 for merge rules on the production modal.

## Amendment 2026-12-23 — start picker, overlay, open after save

- **Start:** before commit, the footer may ask start day + half-hour (`startOn` / `startHm`) using the same `saxlaClinicDays` / `defaultSaxlaDialogStart` rules as the classic modal.
- **Save:** `PackageAssignSeatingOverlay` shows «Идёт посадка процедур» with countdown for the whole commit request (`seatingBudgetMs` from tenant settings). On partial misses the window **stays open**; `AssignSaveOutcomePanel` offers «Досадить» (`seatOrderIds` reseat) like classic Saxla.
- **Seat:** commit runs `placeConfirmedWithinSeatingBudget`; placed rows get cabin/staff from the shared seating engine (not a stale “no cabin forever” state).

## Consequences

New rows are `PROPOSED` until commit seating runs; after a successful seat they have cabin allocations like classic assign. Playwright for this window is not part of the mocked clinic project.
