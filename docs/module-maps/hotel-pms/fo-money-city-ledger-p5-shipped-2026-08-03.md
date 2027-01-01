## FO money / City Ledger (P5 — shipped 2026-08-03)

| Capability | Coverage | Backlog |
|------------|----------|---------|
| Transfer to CL at checkout | HOT-CO-02 | H-BL-40 |
| Deposit settle / checkout | HOT-CASH-03 | H-BL-41 |
| Payment refunds | HOT-CASH-04 | H-BL-42 |
| Discounts at settle/CO | HOT-CASH-05 | H-BL-43 |
| NA polish | HOT-NA-02 | H-BL-44 |
| Per-guest folio close | HOT-CO-03 | H-BL-45 |
| Agency settlement ops | HOT-AG-02 | H-BL-46 |
| List filters | HOT-UI-01 | H-BL-47 |
| Finance AR terms/aging/match | HOT-CL-05 | H-BL-48 |
| Early unused-nights refund | HOT-CO-04 | H-BL-49 |

**Routes:** `GET /api/payment-methods` (org Sync catalog; guest=1), `POST|GET /api/reservations/[id]/deposits`, `GET /api/reservations/[id]/deposit-targets` (HELD on that stay and guest), `POST /api/folios/deposits/transfer`, `POST /api/reservations/[id]/check-out` (`surplusAction` REFUND|CARRY) (`transferToCityLedger`, `moveGuestDebtToPayer`, `transferToGuestDebt` + note, unused nights opts; clinic `POST stay-procedures` clears future extras / package seats then voids matching charges), `GET /api/reservations/[id]/early-checkout-preview`, `GET|POST /api/reservations/[id]/missed-nights` (night auditor only; posts onto the open business date), `GET /api/reservations/[id]/journal` (same `SatelliteAuditLog`; event list + labeled expand; `section`/`source` filters; IP only with settings permission), `POST /api/folios` (Accept payment: cashier `paymentCategory` LODGING|CLINIC|FB|OTHER via `postStayCategoryPayment`; legacy article path kept), `POST /api/folios/category-refund` (mid-stay return of unused credit in one category+pocket via `refundStayCategoryCredit`; header + folio cash bar `FolioCategoryRefundModal`), `POST /api/folios/settle` (cash/fiscal outside DB interactive txn; DEPOSIT/discount, FIFO allocation), `POST /api/folios/charges/[chargeId]/transfer`, `POST /api/folios/charges/[chargeId]/pay` (Bu sətri ödə / `FolioPayLineModal`; GUEST open folio only), `POST /api/folios/charges/[chargeId]/void` (reason required), `POST /api/folios/charges/[chargeId]/adjust` (counter-line, original charge stays), `POST /api/folios/payments/[id]/refund` (reason required), `POST /api/folios/[id]/close`, `GET|POST /api/agencies/[id]/settlement`, **`POST /api/internal/v1/city-ledger/payment-applied`** (Finance → hotel; Bearer event token; HOT-CL-07). UI: reservation card Folio tab modals (`/folio/[id]` redirects there); one check-out dialog `FolioCheckoutModal` from the folio tab, the room rack, and the card stay action (blocks only for folios in debt: guest = pay now or leave debt on guest with a note; agency/company = pay now on that folio with cash, card + terminal, or bank transfer, or City Ledger; nothing preselected). `transferToCityLedger` must be `true` explicitly; unresolved agency/company debt returns 409 `PAYER_DEBT_UNRESOLVED`; `/reports/agency-ledger`, `/operations` polish. Finance: `/reporting/aging`, `/sales/invoices/allocate` (+ bank match → hotel callback). Card tender requires an explicit bank terminal once BANK_POS rows exist. ADR: `docs/adr/hotel/fo/hotel-folio-desk.md`, `docs/adr/satellite-peer-url-resolution.md`.

**Fiscal receipt metadata:** folio payment, deposit, settlement pending, and payment-intent rows store nullable vendor-blind `fiscalMetadata` (`longId`, `shortId`, `documentNumber`, `shiftNumber`, `intRef`) beside `fiscalReceiptId`. Refund and payment-void pass that JSON plus line items into `@era/fiscal`. Hotel does not import Omnitech.

**UAT:** `doc/UAT-SMOKE.md` §27 P5 FO money. Unused-nights refund: §33.

**Check-out day axis:** the reservation-card stay action (plane and footer) and the early-versus-regular window inside `checkoutReservation` use the open business day (`HotelProfile.currentBusinessDate`). The Asia/Baku calendar is used only when that day is missing. Unused-nights refund (`GET …/early-checkout-preview`) still uses the wall calendar.

ADR: `docs/adr/hotel/cashier/hotel-city-ledger-and-fo-money.md`. Early leave: `docs/adr/hotel/cashier/hotel-early-checkout-unused-nights.md`. Boundary: `docs/HOSPITALITY_FINANCE_BOUNDARY.md`.
See also: `doc/BACKLOG-PRODUCTION.md` § P5 · `docs/COVERAGE_MATRIX.md` HOT-CASH/CO/CL/NA/AG/UI.
