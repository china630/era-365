# Clinic — package assign v3 preview and commit

## Status

Accepted, 2026-12-16. Amended 2026-12-20: clinic staff with the matching assign permission. Not SHIPPED / not Pilot.

## Decision

`POST /api/sanatorium/episodes/:id/package-assign/v3/preview` needs `api:sanatorium.episodes.read`. `…/commit` needs `api:procedures.confirm`. Both keep episode data-scope. They are no longer platform super-admin only.

- Preview builds a plan and writes nothing, including no `PatientContraindication`.
- Commit writes only the orders the plan names: cancel, move (time only, same cabin), and create. A stale `baseVersion` is `STALE_BOARD` (409) and writes nothing.
- Series rhythm counts every bath in the cohort: `rhythmGroup` when set, otherwise `seriesId`. A gap at least as long as the mode's rest days resets the streak. This planner does not add the column; it reads `rhythmGroup` from the day series. `fillsRestDays` stays on its own series.
- A package stepper never creates a paid seat. A full package day is skipped. A remainder is a miss with a per-day reason. Minus removes the farthest future unpaid paid seat of that code before a package seat, and skips an already-paid seat.
- A replacement is judged on that procedure's own blocked zones, not the predecessor's.
- Unplaced paid days are `unplacedPaidAdds` (one day, or every miss day when `ymd` is omitted) and only after confirmation. `unplacedPackageContinue` places one later package seat when a legal day exists.
- Checkout morning is an ask. No new hold is written on the checkout day unless the answer is `place`. Existing holds stay.
- Audit `package_assign` records the action source of each placed row (`stepper`, `autoplan`, `click`, `reschedule`).

## Amendment 2026-12-23 — Saxla clock, seating, commit

- **Start dialog:** v3 commit accepts `startOn` + `startHm` from the modal (Nest `packageAssignV3RequestSchema`). The first-save default rounds Baku time up to the next **half hour** (`defaultSaxlaDialogStart`, `:00` / `:30` picker). Later saves use `saxlaRepeatClock`: on today, search starts at `max(remembered, next half hour)` when the remembered time has passed; later course days keep the remembered `startHm`. Audit stores remembered vs clamped `searchHm` like classic Saxla.
- **Seating:** new plan rows are `PROPOSED`, then commit calls `placeConfirmedWithinSeatingBudget` — the same engine as classic package assign — which assigns cabin, staff, and `resourceBooking` under one `Tenant.packageAssignSeatingBudgetMs` deadline per save (default 60s). Pay-and-place extras on other routes use the same tenant setting, not a hard-coded 12s cap.
- **UX:** v3 does not auto-close after Saxla; misses stay on the form with «Досадить» like the classic modal.

## Consequences

`DAY_TIME_MANUAL` still lets the stepper pick the time. An explicit click time outside the offered windows is refused. Stepper-created orders start without a cabin; commit seating assigns one when the engine finds a slot. A click or a seat edit that names `cabinId` / `staffId` stores that choice. Offered windows, block day caps, prices, and catalog names come from clinic settings, the package block, and the locale catalog — not from a fixed six-slot list. This route does not move sessions the plan did not name.
