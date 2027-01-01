# ADR: Paid doctor visit validity window

## Status

Accepted — 2026-12-22

Related: [clinic-paid-diagnostics-from-episode.md](../lab/clinic-paid-diagnostics-from-episode.md) · [clinic-episode-as-clinical-course.md](./clinic-episode-as-clinical-course.md) · [clinic-cashier-ops.md](./clinic-cashier-ops.md)

## Context

A paid `VISIT-*` cheque (walk-in or in-house) is one clinical visit. Clinics also sell a follow-up window: after that cheque is paid, later visits with the **same doctor** can be covered at `0 ₼` until a configurable Asia/Baku calendar end. The existing `Visit` row stays the document. A second visit module would split money, pay-gate, and bonus.

Sanatorium intake (`VISIT-SANATORIUM-INTAKE`) is not this product.

## Decision

1. **Extend `Visit`.** Optional `visitContext` (`STANDALONE` | `WITH_TREATMENT` | `ADDITIONAL_IN_COURSE`) and optional `entitlementId` when a follow-up is covered by an active window.
2. **`PaidVisitEntitlement`.** One row per paid source visit: `organizationId`, `patientRefId`, `practitionerId`, `serviceCode`, `sourceVisitId`, optional `clinicalEpisodeId`, `mode` (`UNLIMITED_WINDOW` | `SINGLE_VISIT_WINDOW`), `validFrom` (`paidAt`), `validUntil` (payment Baku day + `paidVisitValidityDays`), `status` (`ACTIVE` | `EXPIRED` | `REVOKED`), `usedVisitsCount`.
3. **Open the window only when the visit is settled** (`settledAt` set) and `amountNet > 0`. Walk-in Extra tickets Pay posts a hotel pending first; the window opens on settlement confirmation. Cashier `POST /api/cashier/bills/:visitId/settle` opens it on every channel. Reverse (`reverseDiagnosticPayment` or cashier void) sets `REVOKED`. Re-pay of the same source visit reactivates that row.
4. **Scope is `(patient, doctor)`.** Another doctor's visit does not consume the window.
5. **Auto-apply** on `/appointments`, diagnostics extras, and `POST /api/paid-doctor-visits` when an `ACTIVE` window covers today in Asia/Baku (and `usedVisitsCount === 0` for `SINGLE_VISIT_WINDOW`): price `0`, `settledAt` now, link `entitlementId`, increment `usedVisitsCount` after the visit row exists. `forceNewPaid = true` skips the window and opens a new paid cheque.
6. **Pay gate stays strict.** Unpaid `amountNet > 0` still returns `409 VISIT_AWAITING_PAYMENT`. Covered visits are settled at create, so they pass.
7. **Doctor bonus once.** The source paid visit can earn bonus. A covered follow-up (`entitlementId` set) is skipped in bonus compute even if `settledAt` is stamped.
8. **Expiry.** After `validUntil`, an unused or finished window becomes `EXPIRED`. No auto-refund. Clinic admin reviews `/reports/expired-paid-visits`.
9. **Settings.** Tenant `paidVisitValidityDays` (default 30, min 1, max 365) and `paidVisitDefaultMode` (default `UNLIMITED_WINDOW`).
10. **Appointments attach the open course.** `createAppointmentWithVisit` sets `clinicalEpisodeId` when the patient already has an OPEN `ClinicalEpisode`. Pattern B with no open course still leaves the visit unattached.

## Consequences

- Reception and doctors create a paid visit from `/sanatorium` **+ Paid doctor visit** or from appointments / Diaqnostika. Cashier and hotel desk still collect unpaid cheques.
- Passport reverse lookup is not on the MDM internal API; desk search covers name, ref, phone, hotel room, and FIN (`lookup-by-fin`). Quick-register still requires FIN or passport for MDM create.
- Coverage stays SCREEN until field UAT. Pay-gate and folio keys from the paid-diagnostics ADR stay in force.
