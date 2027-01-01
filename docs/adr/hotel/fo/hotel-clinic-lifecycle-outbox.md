# Hotel → clinic lifecycle outbox

## Decision

Check-in, check-out, early depart, package change, room change, and a guest move write a row in `clinic_lifecycle_outbox` on the hotel before the HTTP call. The row keeps one `correlationId` until the payload changes. A drain every 15 seconds resends until the orchestrator accepts the event. The clinic ignores a second delivery of the same `correlationId`.

The organization on the row is the stay's `organizationId`.

The in-process drain (every 15s) must not use the tenant-extended Prisma client to discover due rows: on SHARED the fail-closed filter throws `SatelliteOrganizationUnboundError`. Drain uses a bare `PrismaClient` to `DISTINCT organizationId` from due outbox rows, then `runWithSatelliteTenant` per org for send/ack. Empty due set is a quiet no-op (no orch/unbound warn spam).

## Reconcile

The clinic process calls the stay reconcile at 06:00 and 18:00 Asia/Baku, and once 20 seconds after boot. `POST /api/cron/episode-hotel-checkout` runs the same pass.

The in-process passes (boot and 06:00/18:00) run outside any HTTP request. On SHARED the process organization bind is cleared at boot, so `reconcileClinicStays` runs each pool organization inside `runWithSatelliteTenant({ organizationId })`, the same as the cron route does through `runCronForEachTenant`. Before this, the first tenant-scoped read (`clinicCutoverPolicy.findUnique`) had no tenant and threw `SatelliteOrganizationUnboundError`, so the boot pass was lost on every start (`clinic stay reconcile failed`). Regression: `era-clinic/__tests__/stay-reconcile-boot-tenant.spec.ts`.

The hotel snapshot lists in-house guests who have a medical package, and which of the clinic's open reservation ids are already `CHECKED_OUT`. The clinic opens a missing course, closes a checked-out or departed guest, and copies package, room, name, sex, and birth date onto an open course. A guest without a medical package is not created. The planned departure date does not close a course.

## Consequences

A lost publish is retried in seconds. A crash after the stay is saved and before the outbox row is written is repaired at the next 06:00, 18:00, or process start. Package and room changes still travel on the live event; the reconcile repeats them when that event was lost.
