# ADR 25.2 — F&B cross-outlet check transfer

**Status:** Proposed  
**Satellite:** `era-fnb-pos`

## Context

Checks are outlet-scoped: one shift, fiscal route, and warehouse per outlet. Operations (move/merge/lines) previously rejected different `outletId`. The approved web POS spec (§22) requires atomic cross-outlet transfer while fired kitchen lines and stock consumption stay on the origin outlet.

## Decision

1. **Service** `executeOutletTransfer` in one transaction with advisory locks on source and target outlets, idempotency via `fnb_client_ops`, and explicit org context on all reads/writes.
2. **Modes** `FULL_TABLE` (ticket `outletId` + table + shift move), `MERGE`, `LINES` with `movedFromTicketId` and merged-close semantics matching within-outlet rules.
3. **Kitchen/stock** `TicketLine.kitchenOriginOutletId` set at fire time; unchanged on transfer. Stock consumption events group by origin outlet at payment. KDS lists lines by `kitchenOriginOutletId` or ticket outlet when null.
4. **Guards** No payments/fiscal docs; discount rules per §22.3.3; `propertyCode` mismatch blocks pair; stale target shift blocks; manager queue + `api:tickets.transfer_outlets` with PIN/queue reuse from ADR 25.1.
5. **Read API** `GET /api/outlets/transfer-targets` and `GET /api/outlets/:id/transfer-tables` for foreign outlet tables without switching PIN session.
6. **Notifications** `OUTLET_TRANSFER` waiter notifications to both outlets.

## Consequences

- New permission `api:tickets.transfer_outlets` (manager by default).
- Does not implement ADR 25.7 consumption timing (PR 6a); transfer itself does not post stock movements.

## Alternatives considered

- Re-fire kitchen at target — rejected (spec §22.6.2).
- Session switch to target outlet for transfer — rejected (spec §22.2.2).