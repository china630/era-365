# ADR: Nafta composed package sell + doctor bonus extras (Wave D)

**Status:** Accepted — 2026-08-30

## Hotel compose

`composeNaftaPackageNightlySell` / `composeNaftaPackageNightlySellBreakdown`:

- **Same package** = the grid cell for the charged room type, meal, adult count, and that night's date.
- **Standart in the mix** = Standart cell of this room type for the Standart headcount; other packages at their standard-room cell (Premium uses its own flat cell).
- **No Standart, one package has two or more guests** = that package's cell of this room type; the others at base.
- **Dermo and Detoks, one each** = Dermo at this room type; Detoks at its standard-room single.
- The +96 companion and half-of-double are not the sell rule.
- Unresolved / EW Rate Code only, or a missing cell → do not invent sell.
- Night audit posts when `medicalPackageCode` (reservation or any pax) resolved — not only `ratePlan.medicalFlag`.
- `syncComposedDailyRates` writes `ReservationDailyRate`; FO folio shows breakdown (`packageCompose`).

## Clinic bonus

`ProcedureOrder.bonusEligible` at COMPLETED via `resolveBonusEligible` (`amountNet > 0`, not imported). A yesterday package start (2026-12-14) uses the same completion, so an in-quota line stays `bonusEligible` false. Doctor-bonus report filters `bonusEligible`, splits **IN_HOUSE / WALK_IN**, applies `Tenant.doctorBonusPercentInHouse` / `doctorBonusPercentWalkIn` (default **0** until FO sets). Package confirm / in-quota lines with amountNet 0 are excluded (W3 entitlement charge keeps package fulfillment at 0).

Paid extras store `prescribedByPractitionerId`: the acting practitioner when they are a doctor, otherwise the earliest `EpisodeCareDoctor` on the episode. Rows that were written without a doctor are backfilled the same way (`prisma/scripts/backfill-extra-prescriber.ts`). The procedure report `fulfillment` view counts package and extra assigned (`scheduledAt`) versus completed (`completedAt`); the amount column is completed paid extras only. `/reports/revenue` sums paid extras, paid lab items, and paid visit lines by the revenue code resolved at read time.

**Honesty (2026-12-04, amended 2026-12-13):** `/reports/bonus` is **COMPLETED paid extras × schedule rates** — `inPackage: false` and `amountNet > 0` only (same rule as `bonusEligible` / procedure-report Yekun). No catalog fill when `amountNet = 0`. `PENDING_PAY` and package in-quota are excluded. Labs (`COMPLETED` / `PUBLISHED` / `RESULT_READY`), diagnostics, and visits still enter category columns. `procedureCompletedExtraAzN` and `bonusProcedureTurnover` stay on procedure extras. A service that matches no named column is `other` (rates default 0) so it is not dropped. Category uses the catalog department, diagnostic modality, and catalog kind when those are unambiguous, then the name.

**Settings blocks (2026-12-13):** `bonus_schedule_json` may store `blocks[]` (`id`, `name`, `nameKey`, `performCategory`, `memberIds`). A saved sheet without `blocks` is normalized into three blocks: doctors (everyone except the two legacy performers), laboratory (`performCategory: lab`, the saved `labPractitionerId`), and diagnostics (`performCategory: func`, the saved `usPractitionerId`). Percents and coefficients are kept. `labPractitionerId` / `usPractitionerId` are derived again on save when that block has one member, so older readers still see the doctor. The settings form no longer has separate ultrasound or lab pickers. The report table groups rows by these blocks, with a block subtotal and one grand total. A person in two blocks is listed twice; the grand total counts each person once.

## Owner KPI money (home)

Executive `blocks.*.amount` hero = **cash still collected** (`paidAt` in range). It is the sum of `amountPaidCompleted` (status `COMPLETED`) and `amountPrepaid` (`SCHEDULED`, `CHECKED_IN`, or paid `PROPOSED`). `CANCELLED`, `NO_SHOW`, `CLOSED_UNPAID`, `PENDING_PAY`, and `UNPAID_MISSED` are never cash, even if `paidAt` is still set (clinic storno sets `CANCELLED` and does not clear `paidAt`). `amountCompleted` is paid completions by `completedAt` and will not equal the hero when a course was paid up front. `amountPending` is unpaid extras whose service date is today or later. Package qty is never AZN.

**Root cause of the inflated Kassada headline:** Pay stamps `paidAt` on every future session of a course at once. Those not-yet-done seats were added to the same headline as completed cash. The completed line used `completedAt` and did not require `paidAt`, so the owner was comparing two different populations (for example 8284 cash-stamped extras against 4319 completions). Nightly auto-close does not cancel a row that already has `paidAt`, so turning that setting off does not remove prepaid seats from the headline. The card now shows the two cash slices separately.

## Related

HOT-PKG-03 (API until UAT), CLI-53 SCREEN; out of CASH/SAN rollups. Amends [hotel-bar-accounting-vs-package-sell.md](../../hotel/cashier/hotel-bar-accounting-vs-package-sell.md).
