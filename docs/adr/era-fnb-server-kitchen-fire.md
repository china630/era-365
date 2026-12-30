# ADR: F&B server-owned kitchen fire and print queue (spec §25.3)

## Status

Accepted with PR 3 of `docs/products/era-fnb-pos-web-ui-spec.md`.

## Context

Web `/api/tickets/:id/fire` only moved line status to `FIRED` while the desktop client created separate kitchen print jobs. Waiter readiness used `PrintJob` type `KITCHEN_READY`. Precheck jobs from web PR 1 were persisted without routing to a physical printer.

## Decision

1. **Single server service** (`executeKitchenFire`) creates kitchen state and optional `PrintJob` rows for web and desktop fire operations inside one transaction, with optional `Idempotency-Key` / `clientOpId`.
2. **Per-outlet delivery mode** (`Outlet.kitchenDeliveryMode`: `SCREEN` | `PRINT` | `BOTH` | `UNSET`) is stored on the outlet and snapshotted on each `KitchenFireBatch`. Migration defaults preserve prior behaviour: printers + till → `BOTH`; printer-only → `PRINT`; till without printer → `SCREEN`.
3. **Waiter readiness** uses `FnbWaiterNotification` instead of `KITCHEN_READY` print jobs; legacy queued `KITCHEN_READY` jobs are backfilled on first waiter-board read.
4. **Desktop print relay** returns only `QUEUED` jobs with both `fnbPrinterId` and `relayDeviceId`, so placeholder jobs without a printer never burst-print. Desktop clients ≥ `0.2.0` receive `serverOwnedKitchenPrint` and must not create duplicate kitchen tickets via `print.relay`.
5. **Precheck** `POST /api/tickets/:id/precheck` resolves `FnbPrinter` + relay like kitchen tickets when configured.

## Consequences

- Kitchen routing reuses existing `FnbPrintRoute` / default outlet printer.
- KDS list is outlet-scoped and excludes `NEW` / served lines.
- Print queue list API filters by role (waiter / kitchen / manager) server-side.
- Further PRs (transfer, approvals) extend the same fire batch metadata without duplicating print creation.