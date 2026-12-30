# ADR: F&B server-owned kitchen fire and print queue (spec §25.3)

## Status

**Proposed** — owner confirmation before merge (spec §25.5).

## Context

Web `/api/tickets/:id/fire` only moved line status to `FIRED` while the desktop client created separate kitchen print jobs. Waiter readiness used `PrintJob` type `KITCHEN_READY`. Precheck jobs from web PR 1 were persisted without routing to a physical printer.

## Decision

1. **Single server service** (`executeKitchenFire`) creates kitchen state and optional `PrintJob` rows for web and desktop fire operations inside one transaction, with optional `Idempotency-Key` / `clientOpId`. Ticket row is locked (`FOR UPDATE`); candidate lines are re-read after the lock; line updates require `kitchenStatus: NEW`; print jobs use only lines this request updated. Web fire keys are stable (`fire:{ticketId}:all` / `fire:{ticketId}:cN`); the server stores `{key}:{sortedLineIds}` so a later fire of new lines is not blocked.
2. **Per-outlet delivery mode** (`Outlet.kitchenDeliveryMode`: `SCREEN` | `PRINT` | `BOTH` | `UNSET`) is stored on the outlet and snapshotted on each `KitchenFireBatch`. Follow-up migration `20261230220000` recomputes non-UNSET outlets from `orgHasKitchenModule` (`fnbKitchenOn`: unmetered full F&B or `fnb_kitchen_kds`) plus active printers (§23.3.1a). `cap_till` is the till capability, not the delivery switch. Owner confirmation of any remaining production SCREEN choice stays open.
3. **Waiter readiness** uses `FnbWaiterNotification` (with `recipientStaffRosterId`) instead of `KITCHEN_READY` print jobs; list / read / read-all filter by the session roster id. `waiterStaffRosterId` is set on web, desktop, split, room-service, and reservation ticket create.
4. **Desktop print relay** delivers structured `kitchenRenderV1` / `precheckRenderV1` plus legacy `payloadB64` + `printerId`. Desktop **≥ 0.2.0** renders the structured document with the local ESC/POS encoder (CP857 plus bitmap fallback for ə/Ə and missing glyphs). Clients **&lt; 0.2.0** keep local kitchen printing. `GET …/print-relay` returns only `QUEUED` + `PENDING`, then claims the job as `PRINTING` + `DELIVERED`. Unacked `PRINTING`+`DELIVERED` jobs older than 5 minutes become `FAILED` / `print_outcome_unknown` and are not auto-reprinted. Ack sets `PRINTED`. Retry refuses `PRINTING` and rebuilds a missing payload after a printer is configured.
5. **Precheck** `POST /api/tickets/:id/precheck` stores `precheckRenderV1` when a printer and relay exist; unroutable jobs are `FAILED`, not queued placeholders. Idempotency uses client-supplied `Idempotency-Key` only.
6. **Kitchen ticket language** is the outlet/org `FnbSetting` `print.locale` or `locale` (default `az`), independent of the staff UI locale (§23.3.5). Routing honours `FnbPrintRoute.copies` (§23.3.4).
7. **§23.1.8** waiter/KDS boards keep outlet SSE (`useOutletStream`) plus poll. **§23.3.8** `shouldAutoRetryPrintJob` is not scheduled; unknown outcomes never auto-retry.

## Consequences

- Catalog version 9 grants `screen:waiter_kitchen` to stored waiter, cashier, manager, and owner roles.
- Migration `20261230210000` cleanup is narrowed by `20261230230000`: restore desktop jobs failed only for a missing `payloadB64`, then fail server QUEUED jobs that have neither structured render nor `payloadB64`.
- Copy reprints the original job `lineIds`. Move APIs enqueue `KITCHEN_MOVE` chits.
- Void/move kitchen chits sit next to relay delivery. Auto-retry remains a documented non-scheduler.
