# ADR — Satellite SKU park queue (Finance)

**Status:** Accepted (2026-12-23)

## Context

Hotel night audit and clinic consumable events send quantity lines keyed by satellite SKU codes. Finance may not have a matching `Product.sku` on day one. Rejecting the whole hotel day document blocked night audit and forced accountants to fix the catalog before any money posted.

CounterpartyCardRequest already shows the pattern: queue the gap, accept the operational event, post what is known.

## Decision

1. Unknown external SKU on a **quantity** line never rejects the hotel day document or clinic DIRECT stock path.
2. Finance posts money and known qty lines immediately. Unknown qty lines are stored in `satellite_qty_line_parks` with status `PENDING`.
3. Accountants map `externalSku` → Finance `productId` in `satellite_product_sku_aliases`. Mapping reposts all pending parks for that code (idempotent journal `sku-park:{parkId}`).
4. Notifications point to Finance `/inventory/satellite-sku-mapping`. Duplicate reject reasons are not re-notified; new park batches notify per SKU.

## Out of scope (separate architecture)

OUR/EXTERNAL/NONE finance binding modes, external 1C connectors, and warehouse ownership redesign.

## References

- `SatelliteSkuMappingService` in era-finance-core
- [HOSPITALITY_FINANCE_BOUNDARY.md](../HOSPITALITY_FINANCE_BOUNDARY.md)