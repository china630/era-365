# Closed unpaid (past paid extras)

Past paid-extra procedures, labs, and imaging diagnostics that were never paid and never completed move to `CLOSED_UNPAID` at 00:30 Asia/Baku (`POST /api/cron/closed-unpaid-sweep`, `?dryRun=1` counts only). The resource booking is not deleted, so the day matrix still shows a muted hatched bar. `CANCELLED` and `UNPAID_MISSED` still free the cabin.

## What is not selected

- Package lines (`inPackage`). Missed package FIXED sessions stay on the existing NO_SHOW sweep.
- `autoPaidStay` labs (paid-on-open flag). Checkout still cancels an ORDERED auto-paid row through the existing path.
- Rows already `NO_SHOW`. They stay `NO_SHOW` and keep the bar.
- Completed work, in-progress labs, and zero-amount rows.
- Future dates. They stay in «Ödəniş gözləyir».
- Lab and imaging `LabOrder` rows whose linked episode is still `OPEN` (guest in-house). They stay awaiting payment for the rest of the stay. A closed or checked-out episode, or no episode, keeps the date rule above. Procedure orders are not affected.

`UNPAID_MISSED` remains the status that frees a cabin (future unpaid seat at checkout). A past `PENDING_PAY` seat is closed as `CLOSED_UNPAID` instead, including when checkout runs `closeUnpaidExtras`.

Checkout also closes the lab and imaging extras the night sweep left open. `closeUnpaidExtras` (`reason` `unpaid_checkout`) calls `closeCheckoutUnpaidLabs` for non-package, non-`autoPaidStay` `ORDERED`/`COLLECTED` rows with `amountNet > 0` and no `paidAt`/`settledAt`. Day-end still cancels other past `ORDERED` labs, and that cancel skips an `OPEN` episode. `autoPaidStay` checkout cancel is unchanged.

The episode card (Diaqnostika on the patient course) lists `CLOSED_UNPAID` labs with the same label and tone as `/lab-orders`. Reopen to awaiting payment or paid is shown only with `api:procedures.reopen_closed_unpaid`, the same permission the lab list already uses.

## Capacity

History of a past day still paints `NO_SHOW` and `CLOSED_UNPAID` as occupied. Placement for today and later ignores those statuses, and guest-equivalent `scheduledSlots` does not count them. That keeps a past unpaid seat visible without blocking a new booking on another day.

## Owner cards

Before this change the hero summed `amountNet` for every non-package extra with `paidAt` in the range and no status filter. «Ödəniş gözləyir» summed every non-cancelled extra with `paidAt` null and `scheduledAt` in the range, including past no-shows and past unpaid planned rows. That pending sum is the unpaid money that sat on the Prosedurlar / Diaqnostika / Analizlər cards (the figure an owner can read as one total, including a month of unpaid extras such as 9937 AZN).

After the change the hero is `paidAt` cash excluding `NO_SHOW`, `CLOSED_UNPAID`, `CANCELLED`, `PENDING_PAY`, `UNPAID_MISSED`, and `PROPOSED`. Pending is only still-open unpaid rows whose service date is today or later. `Cəmi` skips `CANCELLED`, `NO_SHOW`, and `CLOSED_UNPAID`. Those statuses stay as their own rows in the status table.

## Reopen

`POST /api/cashier/closed-unpaid/reopen` with `{ kind, id, target: AWAITING | PAID }` requires `api:procedures.reopen_closed_unpaid` (reception / cashier, and clinic admin). Each change writes `CLOSED_UNPAID` or `CLOSED_UNPAID_REOPEN` on the clinic audit log. The resource id is not cleared.
