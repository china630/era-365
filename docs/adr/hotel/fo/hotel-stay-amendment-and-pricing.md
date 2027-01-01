# Hotel stay amendment and pricing (Nafta FO)

**Status:** Accepted  
**Date:** 2026-08-24  
**Apps:** `era-hotel-pms`, `era-clinic` (remaining procedures), orchestrator fan-out

## Decision

Do not clone Opera (folio windows, upgrade offers, share split). Copy Opera **laws** only:

- Posted nights are not rewritten.
- New charged product (`roomTypeId` + `ratePlanId`) starts from an **effective date** (stay slices: `[from, to)` exclusive).
- Saving the reservation card clamps those slices to the header stay. A missing door on a live segment is pinned to the header door. The charged `roomTypeId` on an existing slice is not rewritten. A slice must not run past checkout, so the room plan bar ends with the card. When the header arrival moves earlier onto the same door and tariff (for example **CHECK_IN_EARLY** pulling the arrival day back), `alignStaySlices` stretches the touch segment from the new arrival instead of inserting a separate gap row, then coalesces any adjacent same-door/tariff segments in one pass. Room moves on different doors stay separate segments.
- Physical door type may differ from charged type (`givenRoomTypeId` / complimentary relocate). Inventory follows the physical door once a door is assigned.
- Manual Price is **stay-level** (nightly or stay total spread). Stay % is mutually exclusive. Per-night lock only.

Occupancy drop when a companion **departs** mid-stay (adults/children from an effective date, stay remains `IN_HOUSE`) is the same pricing law — [hotel-reservation-card-and-party-ops.md](./hotel-reservation-card-and-party-ops.md) D4. It is not unused-nights refund of the whole stay.

Three FO actions:

1. **Door move** (rack DnD) — same charged type, or the hotel covers another type (`givenRoomTypeId`). Not a paid upgrade. An in-house move checks and paints only nights from today (Asia/Baku) through checkout. Nights already lived stay on the old door and do not block the new one. A confirmed hold that overlaps that tail still blocks the door. On the reservation card, a different given type asks who pays: hotel covers (charged type unchanged), guest pays the given class (charged type becomes the given type for remaining nights), or a downgrade (hotel refund vs guest asked for cheaper). Never label a cheaper given type as an upgrade. Check-in marks the occupied door Dirty. Saving that in-house card, including a room change, does not re-check cleanliness of the door the guest is already in. Share overlap, capacity, and names still run. An immediate move onto a vacant door that is not Clean or Inspected is refused and names that target door. A door that still has another in-house guest, or a move date still in the future, waits. The door the guest leaves becomes Dirty, with a housekeeping task, unless the move is the arrival-day "did not occupy" case that puts it back to Clean. A stay that has not arrived may still hold a dirty in-service door. Check-in into a dirty door stays refused.
2. **Product change from date** — wizard (preview + apply). Recalc remaining unlocked nights; Manual Price freezes remaining amounts.
3. **Clinic remaining replan** — `SATELLITE_HOTEL_STAY_PRODUCT_CHANGED` cancels future `PROPOSED`/`SCHEDULED` procedures and updates program code. Does not cancel `COMPLETED` / `CHECKED_IN` / `NO_SHOW`.

Same-day folio: if tonight is already posted, add one `RATE_ADJ` difference line (`externalRef` `rate-adj:{resId}:{date}`). Package EOD lines **scale** so Σ = that night’s sell (`ReservationDailyRate.amount`).

A rate-plan change (card save or the wizard) appends `StayTariffChange` (from code, to code, effective time). The reservation journal shows that line next to room moves. Posted nights stay as they were.

Card save, an Elektra upsert, and an OTA modify move `ratePlanId` on slices that still carry the previous plan, from the first night that is not posted and not before the open business date. A slice that already has a different plan is left as its own segment. Charged `roomTypeId` is not rewritten. The nightly rebuild runs once, after that move. Check-in prices any night that has no daily-rate row before the stay becomes `IN_HOUSE`. A rebuild that fails after the status is saved does not fail the check-in. Night audit posts medical and Infotur from the card tariff: the sell amount is the stored night price, and the revenue lines are that tariff's package lines. Infotur with nothing to split still posts the stored amount as a room charge. A flat zero on a stale slice is not the guest's price.

A reservation-card save compares arrival, departure, room type, and rate plan to the stored stay with the hotel civil date (`hotelDateKey`, Asia/Baku). Stop-sell, closed-to-arrival, closed-to-departure, and min/max stay run only when one of those four actually changed. A date-only extension checks stop-sell on the new nights and closed-to-departure on the new checkout. It does not re-apply closed-to-arrival or min stay to nights the guest already holds. Echoing the same dates, or saving a note, phone, or guest on an `IN_HOUSE` stay, does not trip an active stop-sell.

`transferDecisions` is not a reservation column. Transfer, medical-package, and package-sell checks run before the first write. The reservation row, the party rows, the nightly rates, and the stay slices then commit in one transaction. A failed check leaves the previous dates and guests in place.

Party rows are matched by `ReservationGuest.id` (then by linked `guestId`). The save updates those rows, inserts only new people, and deletes only people who left the party. Guest-app sessions, stay orders, and family grants stay attached to the rows that remain. Incomplete names block assigning or changing a door. They do not block a save that keeps the same door.

The card builds check-in and check-out with an explicit `+04:00` offset. Confirming a commercial amend sends the whole open form plus `commercialAmendMode`. Check-in saves a dirty card first and does not reload the form when the server answers `GUEST_CHECK_IN_INCOMPLETE`. A transfer-date retry keeps the room-move choice already confirmed. Overlap warnings POST the party currently on the form. Check-in readiness uses the same gaps as the server: birth date from the row or the linked profile, phone from `profile.phone` or a MOBILE/PHONE/WHATSAPP contact.

## Stay billing

`Reservation.billingMode`:

| Mode | Room nights | Extras (restaurant, clinic, folio) |
|------|-------------|-------------------------------------|
| `NORMAL` | Tariff grid | Charged |
| `COMP` | 0, occupancy complimentary | Charged |
| `HOUSE` | 0, occupancy house use | Posted, then offset so the guest balance stays 0 |

Meal plan (BB/FB) is not this mode. A zero nightly price is legal only for `COMP` and `HOUSE`.

The same zero applies to a medical package night, not only a room night. Unposted nights in the compose grid are stored as 0, including a night the desk had fixed by hand. Night audit, a manual room post, and missed-night catch-up post 0 even when a stored night still shows a tariff. A posted night's stored tariff is left as it was. Setting compliment writes a credit against lodging already on the folio (room, package, rate adjustment). Setting house use writes a credit against every open charge so the guest balance is 0. Compliment extras stay payable. The day document counts a compliment lodging line as comp, and any house-use line as house use.

## Check-in and clinic

Clinic receives a guest at check-in when that guest has an explicit medical package, and again when that package changes on an in-house stay. Saving a reservation that is not yet in house does not open a clinic episode. The guest-row menu can admit that person to the sanatorium before check-in: the same check-in event, an open folio that accepts clinic charges, and no room occupancy. Hotel check-in finds that episode and clears the mark. Cancelling the admit or the stay closes that person's episode. The tariff does not fill a package the receptionist left empty. `WALKIN` hides the package column and does not send clinic.

A past arrival date moves to the business day on check-in. Nights before that day are dropped and not charged. The confirmation text names the new date only in that case.

The Walk-in Leisure agency name does not mute clinic. The Elektra bridge still treats that label as non-medical when the imported tariff is not a medical `PKG-*` SKU (Infotur does not count).

## Coverage

`HOT-FO-04` = **API** until UAT-SMOKE §35 is signed. Do not Scaffold-green `AC-HOT-AMEND`.
