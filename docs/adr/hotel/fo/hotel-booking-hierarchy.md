# ADR: Hotel booking hierarchy (Block -> Booking -> RoomStay -> Assignment)

**Status:** Accepted
**Date:** 2026-07-22
**Scope:** `era-hotel-pms` — FO reservations, corporate allotments, folio ownership

## Context

One Reservation row mixed booking + product + assignment. Corporate negotiation blocks were missing (`ContractAllotment` remains contract quota only).

## Decision

### Mapping (variant A)

| Domain | Prisma | Notes |
|--------|--------|-------|
| Allotment block | AllotmentBlock + lines | TENTATIVE/DEFINITE/CANCELLED/RELEASED; cutoff soft-release |
| Booking | ReservationGroup | folioMode, allotmentBlockId, envelope dates |
| RoomStay | Reservation | One **door + charged product** (`roomCount=1`); optional `roomId`. Party (`ReservationGuest`) lives on the stay — not “one person per row”. See [hotel-reservation-card-and-party-ops.md](./hotel-reservation-card-and-party-ops.md) |
| Assignment | roomId + share pool + shareBedIndex + Stay | Physical door; share pool for union twin — see [hotel-shared-twin-assignment.md](./hotel-shared-twin-assignment.md) |
| Master guest | ReservationGuest.isPrimary | Folio owner per stay (PRIMARY mode) |
| Party billing | Reservation.partyBillingMode | PRIMARY (one owner) / EQUAL (each ownsFolio → personal GUEST folio) |
| Folio mode | ReservationGroup.folioMode | INDIVIDUAL / MASTER / SPLIT |

### Implemented follow-ups

- Room stays under a booking (`Reservation.groupId`) are part of the regular FO reservation list (`GET /api/reports/reservations-grid`). Default scope is all stays, so a door held by a group is visible in the same status chip as an individual stay. `scope=individual` keeps `groupId` null; `scope=group` keeps grouped stays only. Search matches room number, `resNo`, `voucherNo`, and group code/name. Each grouped row returns `group: { id, code, name }`. The room plan and the tape chart are unchanged.
- `/fo/groups` uses the same list shell as `/fo/reservations` (status chips, filter bar, one-line rows). A row shows the group name, the responsible person, agency/company, stay, room count, status, and balance. It does not stack room guest names. Opening a row selects the **Group (all N)** chip. That view edits shared name, responsible person, agency/company, and notes, and can change dates or cancel the checked rooms. A room chip still opens that room's own card. `POST /api/reservation-groups/:id/dates/preview` and `POST …/dates` reprice and check availability per room (`patchReservationFull`). Checked-out, cancelled, and no-show rooms are skipped. An in-house room keeps its arrival. The group tab sends only the date the desk edited, so a checkout-only change does not replace each room's own check-in with the header arrival. `POST …/cancel` cancels checked rooms that are still pre-arrival (`OPTION` or `CONFIRMED`). `IN_HOUSE` stays in the default bulk-date selection and is omitted from cancel (unchecked and disabled in that dialog); `cancelReservation` rejects any status that is not pre-arrival (`CANCEL_NOT_PRE_ARRIVAL`). `PATCH /api/reservation-groups/:id` writes only the shared fields that changed. A name-only save does not clear `booker`, `companyId`, or `agencyId`. An intentional agency or company change uses the same payer rules as the stay card (`AGENCY_REQUIRED_FOR_PAYER`, `COMPANY_REQUIRED_FOR_PAYER`, `CONTRACT_REQUIRED_FOR_PAYER`, `COMMERCIAL_AMEND_REQUIRED`) and does not leave `roomPayer=AGENCY` with a null agency or a contract for the previous party. `POST /api/reservation-groups/book` creates the envelope and every room in one attempt: if a later room fails, the stays and the group are deleted before the error is returned. Adding a room copies `roomPayer`, `commissionBasis`, and the booker fields, so a guest-paid stay with a company and no contract does not become `CONTRACT_REQUIRED_FOR_PAYER`.
- Cutoff cron: POST /api/cron/allotment-block-cutoff (Bearer HOTEL_CRON_SECRET) -> RELEASED
- MASTER/SPLIT posting: booking-folio.service routes room&tax to AGENCY on master stay; extras to GUEST
- Pickup UI: `/distribution/allotment-blocks` — create/edit multi-line blocks, optional sales contract link, status transitions, Pickup creates Booking + N stays
- Booker / contact guest on `GroupBookingModal` and allotment pickup is a Guest (`GET /api/guests`). If the person is missing, the field adds them with `POST /api/guests` (first and last name required; phone and email optional) and selects the new id. An existing email, phone, or contact-less exact name is selected instead of creating a second card. A second click while the request is in flight does not post again. Other booking fields stay as entered.
- Contracts bridge: `/distribution/contracts` → **Create block** opens allotment-blocks with `?contractId=` prefilling season/agency

### Still deferred

- Prisma rename Reservation -> RoomStay (semantic only today)
- Person-level **Depart guest** / **Move guest** / **Swap rooms** and reservation-card IA target — [hotel-reservation-card-and-party-ops.md](./hotel-reservation-card-and-party-ops.md)

## References

- hotel-b2b-sales-contracts.md
- era-hotel-pms/.cursor/rules/era-hotel-pms-ui.mdc

## Related

- [hotel-fo-screen-chain.md](./hotel-fo-screen-chain.md) — FO menu priority and sellable vs doors
- [hotel-shared-twin-assignment.md](./hotel-shared-twin-assignment.md) — union share pool (not household party)
- [hotel-reservation-card-and-party-ops.md](./hotel-reservation-card-and-party-ops.md) — stay card IA; exclusive party vs share vs booking
