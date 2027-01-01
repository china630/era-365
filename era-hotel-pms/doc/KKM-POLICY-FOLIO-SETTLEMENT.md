# Folio settlement — KKM policy (Nafta default)

Nafta P2 split checkout supports multiple tender lines (`CASH`, `CARD`, `LOYALTY_POINTS`, `COMPANY_ACCOUNT`).

## Receipt mode

| Setting | Behavior |
|---------|----------|
| `PER_TENDER` (default) | One fiscal receipt per `CASH` / `CARD` line in `settleFolio` |
| `SINGLE` | One combined receipt (requires legal review before enable) |

Configure on the orchestrator org card (**Payments → Omnitech policy**). Values sync to satellites as `fiscalSettings` on runtime-config. Defaults: `depositFiscalMode=ORDINARY_SALE`, `mixedTenderReceiptMode=PER_TENDER` (Nafta).

**Folio settle (mixed cash + card):** when `mixedTenderReceiptMode=SINGLE`, `settleFolio` issues one Omnitech sale for all cash/card lines (`documentRef` `settle:{settlementId}`) and records payments with `skipFiscal`. If that shared sale returns `SALE_WAITING_REGISTER`, payments still use `skipFiscal` so per-line fiscal does not duplicate the deferred receipt.

**Prepay offset (API 6.20):** offset amount is capped by **folio charges** (gross), not the unpaid balance after deposits were moved onto the folio — e.g. charges 1000 / prepay 1000 / balance 0 still offsets 1000. `PER_TENDER` attaches prepay on the first fiscal line (`line + prepaymentSum` goods). Deferred offset uses `settle-prepay-offset:{settlementId}` (not `settle:{id}`) and does not rewrite cash/card payment receipt ids; `prepayOffsetFiscalPending` clears only after offset is issued or queued.

**Queue recovery:** hotel Nest starts `startHotelFiscalSaleQueueBackgroundDrain` so `WAITING_REGISTER` rows complete without another sale; completion writes fiscal ids back onto `FolioPayment` / `FolioDeposit` / hub pending rows.

`HotelProfile.integrationSettingsJson.mixedTenderReceiptMode` is legacy fallback only when org policy is absent.

## Flow

1. Applied deposits (H-BL-10/41) reduce balance before settlement — apply on check-in **and** settle/checkout (`DEPOSIT` method). See [ADR](../../docs/adr/hotel/cashier/hotel-city-ledger-and-fo-money.md).
2. CARD lines may capture pre-auth (H-BL-02) via `authorizationId`.
3. LOYALTY_POINTS burns orchestrator ledger (`POST platform/loyalty/v1/points/burn`).
4. Checkout blocked until **guest** folio balance ≤ 0 — COMPANY/AGENCY may leave-on-CL when gate passes (**H-BL-40**).
5. Payment refunds after settle = **H-BL-42** (mock fiscal; not void charge).

## API

- `POST /api/folios/settle` — `{ folioId, lines: [{ method, amount, … }] }`
- `GET /api/folios/settle?folioId=` — balance preview

See `src/lib/services/folio-settlement.service.ts`.
