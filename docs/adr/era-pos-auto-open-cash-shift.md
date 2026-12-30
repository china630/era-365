# ERA operational cash shift auto-open

**Status:** Accepted (2026-12-30)  
**Applies to:** All ERA satellites that run a point-of-sale cash drawer shift before selling (F&B `PosShift`, hotel `CashShift`, future retail).

## Decision

When staff take the first **sell** action at a till point and no `OPEN` operational shift exists for that point, the server **opens** a shift automatically:

- Opening cash **0** (unless an explicit manager open supplies a float).
- Actor = session staff who triggered the sell (ticket open, line add, or payment).
- Default fiscal device and bank terminal for the point when configured; shift still opens when KKM is missing — fiscal errors surface at first payment.
- Audit row `OPEN` with `automatic: true`.

If an open shift belongs to a **previous business day** (`SHIFT_STALE`), auto-open **does not** run; staff must close with Z first.

**Fiscal KKM shift** (driver session) opens on **first payment**, not on operational shift open — unchanged.

At most **one** `OPEN` shift per outlet/register scope; concurrent first sells must not create two rows (DB partial unique index + advisory transaction lock).

Hotel front cash already uses `ensureOpenCashShift` since 2026-10-28; F&B aligns in PR stage **PR 1** of the F&B web POS spec (`docs/products/era-fnb-pos-web-ui-spec.md`).

## PIN terminal vs staff outlet switch (spec §18.4)

A **manager-bound terminal** defines the till outlet via `POST /api/auth/terminal`. That binding is stored in the terminal cookie and does not change when staff sign in with PIN or access card. PIN sessions set `OUTLET_COOKIE` and JWT `outletId` to the **terminal outlet**, not the roster row’s home outlet field.

`POST /api/outlets/select` remains forbidden for PIN sessions because it would re-bind the device. Multi-outlet staff switching (spec §27.5, PR 1а) is a separate, assignment-checked API that moves the **staff session** between outlets without rewriting the terminal cookie.

## Consequences

- `SHIFT_REQUIRED` should not reach users on normal sells after deploy; UI may still map it to a retry message if ensure fails.
- Manual shift open remains for managers/cashiers who need a non-zero opening float before sales.
- New satellites should reuse the same pattern rather than requiring a separate shift open step before the first ticket.

## Manual float on existing auto OPEN (PR 2 web POS)

When an auto-opened shift (`openingCash` 0, audit `OPEN` with `automatic: true`) already exists, `POST /api/shifts/open` with `openingCash > 0` updates that row once and records `OPENING_CASH_SET`. Other OPEN rows or shifts that already have a non-zero float are left unchanged.