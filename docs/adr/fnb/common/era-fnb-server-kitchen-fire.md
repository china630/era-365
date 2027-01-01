# ADR: F&B server-owned kitchen fire and print queue (spec §25.3)

## Status

**Accepted** (2026-12-30) — owner approved; spec §25.5 satisfied.

## Context

Web `/api/tickets/:id/fire` only moved line status to `FIRED` while the desktop client created separate kitchen print jobs. Waiter readiness used `PrintJob` type `KITCHEN_READY`. Precheck jobs from web PR 1 were persisted without routing to a physical printer.

## Decision

1. **Single server service** (`executeKitchenFire`) creates kitchen state and optional `PrintJob` rows for web and desktop fire operations inside one transaction, with optional `Idempotency-Key` / `clientOpId`. Ticket row is locked (`FOR UPDATE`); candidate lines are re-read after the lock; line updates require `kitchenStatus: NEW`; print jobs use only lines this request updated. Web fire keys are stable (`fire:{ticketId}:all` / `fire:{ticketId}:cN`); the server stores `{key}:{sortedLineIds}` so a later fire of new lines is not blocked.
2. **Per-outlet delivery mode** (`Outlet.kitchenDeliveryMode`: `SCREEN` | `PRINT` | `BOTH` | `UNSET`) is stored on the outlet and snapshotted on each `KitchenFireBatch`. Migrations `20261230220000` and `20261230240000` apply spec §23.3.1a to all outlets from `orgHasKitchenModule` (`fnbKitchenOn`: unmetered full F&B or `fnb_kitchen_kds`) plus active printers. `cap_till` is the till capability, not the delivery switch.
3. **Waiter readiness** uses `FnbWaiterNotification` (with `recipientStaffRosterId`) instead of `KITCHEN_READY` print jobs; list / read / read-all filter by the session roster id. `waiterStaffRosterId` is set on web, desktop, split, room-service, and reservation ticket create.
4. **Desktop print relay** delivers structured `kitchenRenderV1` / `precheckRenderV1` plus legacy `payloadB64` + `printerId`. There is no second server glyph renderer. Desktop **≥ 0.2.0** renders structured jobs locally (CP857 plus bitmap fallback for ə/Ə and missing glyphs). Clients **&lt; 0.2.0** keep legacy local kitchen printing; correct Azerbaijani/Cyrillic for server-owned jobs requires upgrading the relay desktop to **0.2.0**. `GET …/print-relay` returns only `QUEUED` + `PENDING`, then claims the job as `PRINTING` + `DELIVERED`. Unacked `PRINTING`+`DELIVERED` jobs older than 5 minutes become `FAILED` / `print_outcome_unknown` and are not auto-reprinted. Ack sets `PRINTED`. Retry refuses `PRINTING` and rebuilds a missing payload after a printer is configured.
5. **Precheck** `POST /api/tickets/:id/precheck` stores `precheckRenderV1` when a printer and relay exist; unroutable jobs are `FAILED`, not queued placeholders. Response `printerConfigured` is `true` only when the job is queued for relay delivery (printer + relay + printable payload), so guest-browser precheck (#257) opens only when delivery is actually queued. Idempotency uses client-supplied `Idempotency-Key` only. Blocked kitchen fire results are not stored as completed client ops; successful fires still replay per §23.3.3.
6. **Kitchen ticket language** is the outlet/org `FnbSetting` `print.locale` or `locale` (default `az`), independent of the staff UI locale (§23.3.5). Routing honours `FnbPrintRoute.copies` (§23.3.4).
7. **§23.1.8** waiter/KDS boards keep outlet SSE (`useOutletStream`) plus poll. **§23.3.8** desktop **0.2.0** reports `print.relayAck` with `deliverySeq` and `outcome` (`printed` / `printer_unreachable` / `print_outcome_unknown`). Only `printer_unreachable` (whole job: no bytes sent on any copy; not spooler/config/driver errors) schedules auto-retry. `relayDeliverySeq` never resets on auto-requeue; only increases per claim. (`nextAutoRetryAt`, up to three via `autoRetryCount`); configuration failures and `print_outcome_unknown` never auto-retry. `runScheduledAutoRetries` runs on relay poll after the delay, with conditional `FAILED`→`QUEUED` updates.

## Consequences

- Catalog version 9 grants `screen:waiter_kitchen` to stored waiter, cashier, manager, and owner roles.
- Migration `20261230210000` cleanup is narrowed by `20261230230000`: restore desktop jobs failed only for a missing `payloadB64`, then fail server QUEUED jobs that have neither structured render nor `payloadB64`.
- Copy reprints the original job `lineIds`. Move APIs enqueue `KITCHEN_MOVE` chits.
- Void/move kitchen chits sit next to relay delivery. Desktop `print.relay` replay does not reset `relayStatus` to `PENDING` on jobs already `PRINTING`, `DELIVERED`, or `PRINTED`.
