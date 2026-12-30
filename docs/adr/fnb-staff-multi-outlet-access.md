# ADR: F&B staff on multiple outlets (spec 25.6)

**Status:** Accepted (2026-12-30)  
**Context:** `StaffRoster.outletId` allowed only one ops outlet per PIN/card/desktop session. Multi-property staff (e.g. two cafés in one org) need the same login and PIN on several outlets without duplicating roster rows. Terminal binding stays on one physical outlet; PIN sessions may switch among assigned outlets with PIN re-entry.

**Related:** [commercial-outlet-registry.md](./commercial-outlet-registry.md), [cp-workforce-satellite-provision-sync.md](./cp-workforce-satellite-provision-sync.md), [unified-auth-and-sessions.md](./unified-auth-and-sessions.md), [docs/products/era-fnb-pos-web-ui-spec.md](../products/era-fnb-pos-web-ui-spec.md) §27

## Decision

| Topic | Decision |
|-------|----------|
| SoR | Orchestrator `workforce_fnb_staff_outlet_access` keyed by `employmentId` + `commercial_outlet_id` (F&B satellite commercial outlet code). |
| Projection | F&B `staff_outlet_access` keyed by `staffId` + `outletId`; **writes only** via `POST /api/internal/v1/staff-outlet-access/sync` with monotonic `revision`. |
| Legacy mirror | `StaffRoster.outletId` remains the **primary** outlet mirror, updated whenever projection sync runs. |
| Access check | `hasStaffOutletAccess(organizationId, staffRosterId, outletId)` is the single gate for PIN/card login, switch-outlet, and outlet-scoped ticket/data reads for PIN sessions. |
| Terminal | `POST /api/outlets/select` stays **403** for PIN sessions (no terminal rebind). PIN switch uses `POST /api/auth/pin/switch-outlet` with **full PIN re-entry**. |
| Management | Editable from orchestrator workforce employment UI and F&B `/admin/roster`; F&B API calls orchestrator first, then CP pushes projection (no local-only writes). |
| Migration | Idempotent backfill: one primary `staff_outlet_access` row per existing `staff_rosters.outlet_id`; orchestrator backfill can import F&B export via internal API. |

## Consequences

- New permission `api:staff.outlets.manage` (managers in scope of their own outlet assignments; org admins with `api:outlets.manage` manage all outlets).
- Event/SSE consumers must respect session `outletId` after switch (old outlet stream dropped client-side).
- PR 1б desktop login will reuse the same access service.