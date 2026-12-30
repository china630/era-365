# ADR: F&B server-owned kitchen fire and print queue (spec §25.3)

## Status

**Proposed** — owner confirmation before merge (spec §25.5).

## Context

Web `/api/tickets/:id/fire` only moved line status to `FIRED` while the desktop client created separate kitchen print jobs. Waiter readiness used `PrintJob` type `KITCHEN_READY`. Precheck jobs from web PR 1 were persisted without routing to a physical printer.

## Decision

1. **Single server service** (`executeKitchenFire`) creates kitchen state and optional `PrintJob` rows for web and desktop fire operations inside one transaction, with optional `Idempotency-Key` / `clientOpId`. Ticket row is locked (`FOR UPDATE`); line updates require `kitchenStatus: NEW`.
2. **Per-outlet delivery mode** (`Outlet.kitchenDeliveryMode`: `SCREEN` | `PRINT` | `BOTH` | `UNSET`) is stored on the outlet and snapshotted on each `KitchenFireBatch`. See migration comment `PRODUCTION_DEVIATION_PR3` for existing till outlets without printers (SCREEN, not UNSET).
3. **Waiter readiness** uses `FnbWaiterNotification` (with `recipientStaffRosterId`) instead of `KITCHEN_READY` print jobs; legacy queued `KITCHEN_READY` jobs are backfilled on first waiter-board read.
4. **Desktop print relay** delivers `payloadB64` + `printerId` in each job payload; `clientPrintJobId` defaults to the server `PrintJob.id` for ack. Jobs without a printable payload are marked `FAILED` so they do not block the relay window. Desktop clients **&lt; 0.2.0** keep local kitchen printing and do not receive server-owned kitchen print jobs; clients **≥ 0.2.0** use `serverOwnedKitchenPrint` and execute the server queue only.
5. **Precheck** `POST /api/tickets/:id/precheck` renders ESC/POS on the server when a printer and relay exist; unroutable jobs are `FAILED`, not queued placeholders. Idempotency uses client-supplied `Idempotency-Key` only.

## Consequences

- Kitchen routing reuses existing `FnbPrintRoute` / default outlet printer; copies and specificity refinements may follow.
- KDS list is outlet-scoped and excludes `NEW` / served lines; scheduled lines respect `scheduledFireAt`.
- Print queue list API filters by role and outlet in the database query.
- Void/move kitchen chits and auto-retry policies are implemented in PR 3 scope alongside relay delivery.