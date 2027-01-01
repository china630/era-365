# Clinic — paid placement settings (stored only)

## Status

Accepted, 2026-12-16. Storage only. The current package-assign modal does not read these columns. Assign v3 will. Not SHIPPED / not Pilot.

## Context

The procedure window (spec v7, decisions 7.1 and 7.3) needs two settings before the new modal exists:

- Per procedure: allow a paid repeat of the same code on a day that already has that code. Default off.
- Per clinic: who picks the day and time of a doctor-added paid session. Default full automatic.

## Decision

Additive migration only:

| Column | Default | Meaning |
|---|---|---|
| `ProcedureType.allowPaidSameDayRepeat` | `false` | Paid same-day repeat of this code |
| `Tenant.paidPlacementMode` | `AUTO` | `AUTO` day+time automatic; `DAY_MANUAL` doctor picks the day; `DAY_TIME_MANUAL` doctor picks both |

SatAdmin edits the procedure flag on `/admin/master-data` (procedure type) and the clinic mode on `/admin/settings`. Unknown mode values read back as `AUTO`.

No seated session is moved. No existing row is rewritten beyond the column default.

## Consequences

Preview/commit v3 is the first reader. Until that ships, changing the settings has no effect on placement.
