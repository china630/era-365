# Clinic — session parameter change (in place)

## Status

Accepted, 2026-12-16. Amended 2026-12-20: clinic staff with `api:procedures.confirm`. Not SHIPPED / not Pilot. The current modal does not call it.

## Decision

`POST /api/sanatorium/episodes/:id/package-assign/v3/session-params` needs `api:procedures.confirm` and episode data-scope. It is no longer platform super-admin only.

- Scope `this` edits that future `PROPOSED` or `SCHEDULED` session. Scope `fromDay` edits every future unstarted session of the same code from that day on, package and paid.
- Reason is required, at least 7 characters (`PARAMS_CHANGE_REASON_REQUIRED`).
- Zones, apply mode, laterality, physio fields, and body part go through the existing assign line guard. A contraindicated new zone is `CONTRAINDICATED`. The route does not create `PatientContraindication`.
- The session keeps its time and cabin. If the new body part matches the same code on an adjacent day, or a bath mode change sits next to another bath, the old parameters stay and the response lists `keptOld`.
- Each applied edit writes `PROCEDURE_SESSION_PARAMS_CHANGED` with before, after, scope, and the reason.

`node era-clinic/scripts/audit-open-course-regimes.mjs` only counts open courses with two regimes of one code and live sessions that still store an apply mode with fewer than two zones. It does not write.
