# ADR 25.1 — F&B manager approval queue and unified manager PIN

**Status:** Proposed  
**Satellite:** `era-fnb-pos` (new mode; shared Nest API)

## Context

Till operations (move/merge, void, discount, İkram/Zayi) historically mixed permission checks and manager PIN verification across routes. PIN checks matched any active `MANAGER` roster PIN in the org without login, permission matrix, or outlet assignment. New mode requires a single confirmation path: manager **login + PIN** via orchestrator verification, optional **queue** when the employee lacks rights, and server-side blocking while requests are pending.

## Decision

1. **Model** `FnbManagerRequest` stores org, source/target outlet (same outlet in PR 5), ticket, operation type, JSON params + snapshot, author, reason, status lifecycle (`PENDING` → `APPROVED`/`REJECTED`/`WITHDRAWN`/`STALE`/`EXPIRED`), idempotency key, expiry at end of outlet business day, decision metadata. No PIN stored.
2. **Verification** `verifyManagerForOperation` resolves staff by `User.login`, checks outlet assignment (`hasStaffOutletAccess`), role permissions from FB matrix, and PIN via `verifyRosterPinWithOrchestrator` with per-roster lockout.
3. **Execution** Approved queue items run through `executeManagerRequestOperation`, calling existing line op / void / discount / move / merge services so totals, kitchen, and audit stay consistent.
4. **Guards** Pending requests block conflicting line/check mutations, payment, and are listed when shift close is blocked by open checks. One active request per line; whole-check requests block other requests on that check.
5. **Check void (11.6.4)** Direct `POST /api/tickets/:id/void` requires `api:tickets.void` or manager confirmation — no `tickets.pay` bypass. Classic floor UI hides cancel when `tickets.void` is missing; desktop/legacy callers must use manager confirmation or queue.
6. **Notifications** Reuse `FnbWaiterNotification` with kinds `MANAGER_REQUEST` (manager inbox) and `MANAGER_REQUEST_DECISION` (author). Outlet SSE remains best-effort; clients poll every 15s.

## Consequences

- New endpoints: `/api/manager-requests`, `/api/manager/verify`.
- Touch shared files with PR 4: `NewModeHeader`, `NewModeOverflowMenu`, `ElektraPos`, message bundles (additive keys only).
- PR 6 reuses request model for cross-outlet transfers (`targetOutletId`).

## Alternatives considered

- Separate notification store for requests — rejected; minimal extension of waiter notifications per spec 21.5.8.
- Client-only permission bypass for classic void — rejected per 11.6.4.