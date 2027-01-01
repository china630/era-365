# ADR: Stay room is the clinical episode

## Status

Accepted — 2026-12-14

Related: [clinic-paid-diagnostics-from-episode.md](../lab/clinic-paid-diagnostics-from-episode.md) · [clinic-patient-assignment-ledger.md](./clinic-patient-assignment-ledger.md) · [clinic-episode-as-clinical-course.md](./clinic-episode-as-clinical-course.md)

## Context

Hotel door changes write `ClinicalEpisode.roomNumber`. `LabOrder.roomNumber` and `Visit.roomNumber` were copied once (and visits only while `IN_PROGRESS`). Reports, the lab list, the extra-ticket desk, cashier folio lines, and visit-exam print then showed the old door. That copy was a convenience header field, not a snapshot of the room at collection.

## Decision

1. **Single source of truth** for the guest's door is `ClinicalEpisode.roomNumber`.
2. **Readers** use that door. A visit with no episode may still show `Visit.roomNumber`. `LabOrder.roomNumber` is not read.
3. **Writers** still fill the two columns. Dropping them is a later migration.
4. **`reservationId`** on those headers is unchanged.

## Consequences

- A room move shows the new door on lab orders in the assignment ledger, paid punches, lab list, and extra-ticket room filter without rewriting old orders.
- Header columns are `@deprecated read ClinicalEpisode.roomNumber` until the drop.
