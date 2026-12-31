# ADR 25.7 — Satellite stock write-off timing (shared contract)

**Status:** Accepted — F&B + hotel F&B gate in PR 6a; clinic/hotel HK timing in PR 6b branches; retail/wholesale/aux pending.

**Cutover:** From **2026-12-30** (deploy of PR 6a), existing F&B tenants keep **legacy pay posting** until an admin changes timing in orchestrator/satellite admin. Positions already written off via `SATELLITE_FB_STOCK_CONSUMPTION_COMPLETED` before cutover are not posted again (dedupe key `organizationId + industry_fnb_pos + ticketLineId`).

## Context

Spec §28: F&B must queue stock lines on kitchen fire (and on check close for never-fired items), post once either at **check close** (immediate) or via **hotel night audit** (deferred). Hotel night audit must block while F&B has open checks. Unknown SKUs must not block the day; managers remap and retry. Tenants without ERA Finance may use a webhook adapter or local posted state.

## Decision

1. **Setting SSOT:** Orchestrator table `organization_satellite_stock_write_off_policies` keyed by `(organizationId, satelliteKey)` with `timingMode`: `DEFAULT` | `NIGHT_AUDIT` | `IMMEDIATE` | `DISABLED` | `LEGACY_PAY`. Pending changes apply from the **next business day** (stored as `pendingTimingMode` + `pendingEffectiveOn`).
2. **Resolution:** `DEFAULT` → `NIGHT_AUDIT` when the org uses hotel night audit for that satellite pairing; otherwise `IMMEDIATE`. F&B without finance entitlement may still post to external warehouse or `POSTED_LOCAL`.
3. **Dedupe:** `stockWriteOffDedupeKey(orgId, satelliteKey, sourceLineId)` — one physical write-off per POS line id.
4. **F&B (PR 6a):** `FnbStockWriteOffRecord` queue; fire/close enqueue; void before post cancels; night-audit internal APIs; open-check gate for hotel.
5. **Hotel (PR 6a):** Direct F&B open-check probe + merge F&B qty lines into day document; skip folio qty when `externalRef` is an F&B ticket line ref already in the F&B posting batch (dedupe §28.2.5).

## Satellites that write off stock (PR 6b scope)

**6b pulls (one PR per satellite when inventory is confirmed):** `industry_clinic`, `industry_retail_pos`, `industry_wholesale`, `industry_construction`, `industry_auto_service`, `industry_logistics`. Hotel (`industry_hotel_pms`) stays on night-audit day document for non–F&B lines in 6a; HK/minibar/consumables depth moves in hotel 6b.

| Satellite key | Verified write-off path (master snapshot) | PR 6a scope |
| --- | --- | --- |
| `industry_hotel_pms` | Night-audit day document (`qtyLines` from folio, HK, internal, clinic) | Gate + F&B line merge only |
| `industry_fnb_pos` | Pay event E8 + hotel folio SKU lines | **Implemented** |
| `industry_clinic` | `NIGHT_AUDIT` / `DIRECT` / `AUTO` consumable delivery | **6b (orchestrator policy)** |
| `industry_retail_pos` | Sale event + `stock-write-off` API (finance linkage TBD) | 6b |
| `industry_wholesale` | No automatic qty write-off found | Listed; 6b if confirmed |
| `industry_construction` | Material requests (finance journals only in handlers) | Listed; 6b if confirmed |
| `industry_auto_service` | Parts on work orders (finance journals only in handlers) | Listed; 6b if confirmed |
| `industry_logistics` | Trip handlers — finance only | Listed; 6b if confirmed |

Manual Finance documents (inventory, adjustments) are unchanged.

## Consequences

- PR 6b+ satellites adopt the same orchestrator setting and dedupe contract without new SSOT.
- `LEGACY_PAY` can be removed after tenants migrate to `IMMEDIATE` or `NIGHT_AUDIT`.
- UI uses **классический** / **новый** only for POS shell modes; this ADR does not rename those strings.