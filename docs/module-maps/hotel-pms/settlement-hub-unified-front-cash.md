## Settlement hub (unified Front Cash)

| Route | API | Role |
|-------|-----|------|
| `/front-cash/pending` | `GET /api/settlement/pending`, `POST …/[id]/pay`, `POST …/basket/pay`, `POST …/[id]/void` | Receipt modal (qty/item/amount); CASH/CARD pay runs `ensureOpenCashShift` (same as folio). Basket pay when shared `basketRef`. Unpaid void stays local; paid clinic void before check-in → clinic hotel-void |
| (API) | `GET/POST /api/cash/shifts` (`?action=close`) | Explicit CashShift open/close; money paths prefer ensure-open primary |
| `/front-cash/folio-balances` | `GET /api/front-cash/folio-balances?tab=` | Reservation with folio balances (HOT-CASH-07) |
| `/front-cash/folio-journal` | `GET /api/front-cash/folio-journal?from&to` | Daily folio journal (HOT-CASH-08); mutations are modals on the reservation card Folio tab |
| `/front-cash/desk` | `GET/POST /api/front-cash/desk` | Business-date rows by cash-point department. Empty tenders hidden. Lock closes a row. Double-click opens the employee journal |
| `/front-cash/transactions` | `GET /api/front-cash/journal` | Day journal for night-audit report 05. Not in the cash menu |
| `/settings/departments` | `GET/POST /api/master/departments`, `PATCH /api/master/departments/:id` | Department catalog. `cashPoint` HOTEL / FNB_POS / CLINIC / RETAIL is the drawer |
| `/front-cash/debts` | `GET /api/front-cash/guest-debt`, `POST /api/front-cash/guest-debt/:id/pay`, agency and company ledger panels | One debts screen. Chips: personal (`GuestDebtPayment` reduces the checkout balance; cash, card + terminal, or bank transfer), agency, company. `/front-cash/guest-debt` redirects to `?kind=guest` |
| `/front-cash/agency-ledger` | agency ledger + statement lines + `GET/POST /api/agencies/[id]/city-ledger-snapshot` | Agency CL (HOT-CL-03); Finance re-push (HOT-CL-04) |
| `/front-cash/company-ledger` | company ledger + `GET/POST /api/companies/[id]/city-ledger-snapshot` + POST settlement 409 | Company CL uses the same gate and snapshot event (`companyId`); Finance-only settle |
| `/front-cash/unsettled-departures` | `GET /api/front-cash/unsettled-departures`; retry `POST /api/folios/[id]/retry-cl-invoice` (same VÖEN-card rule as night audit; missing card stays PENDING_AR) | CHECKED_OUT + `checkoutSettlementStatus` PENDING/INVOICED |
| `/agency/ledger` | `GET /api/agency/ledger` (session-scoped) | Portal own CL statement (HOT-AGP-04); read-only |
| `/folio/[reservationId]` | redirect → room plan `?folioStay=` | Opens the reservation card on the Folio tab. Settle, deposit, void, and payment run in modals (HOT-CASH-01) |
| `/night-audit` | pending count badge + NA pre-check / run | Night Audit core (HOT-NA-01); the run button confirms the business date being closed and a second start is refused while the date is locked; polish H-BL-44. When `requireEqaimeForDayClose` is on, the run asks Finance and stays open while a registered invoice has no e-qaimə number. A missing or zero night price follows `stopIfZeroNightPrice` (default on): the preview step stops, the screen shows «Gecə qiyməti — N» and the room numbers, and Günü bağla stays disabled. `COMP` and `HOUSE` are skipped. Policy off: the run names the stay and continues without posting that night |
| `/night-audit/reports` | hub (P1 grids + no-show / room-move / VIP + ops) | EOD ops grids (HOT-NA-03); Management pack deep-links → `/reports` (HOT-RPT spec) |
| `/night-audit/reports/[report]` | `GET /api/night-audit/eod-reports?type&date` | cancelled / created / folio-transactions / room-price-control / no-shows / room-moves / vip-in-house (+ CSV) |
| `/night-audit/reservation-updates` | `GET …/reservation-updates?from&to&action&format=csv` | Not in the night-audit menu. Linked from the EOD pack. Filters + CSV (HOT-NA-04) |
| `/night-audit/year-end` | `GET|POST /api/night-audit/year-end` | Last day only on closed 31 Dec; first day only on 1 Jan. Hotel calendar seal, not finance GL close |
| `/night-audit/logs` | `GET /api/night-audit/runs` | End of day logs |
| `/night-audit/inhouse-daily` | in-house daily report (`?date=`) | NA report 01 |
| Bridge in | `POST /api/settlement/pending` | fb-pos / clinic / retail pending with sku, qty, revenue code (required when amount ≠ 0; `POS_BRIDGE_SECRET`) |

Env: `FNB_POS_URL`, `CLINIC_URL` for settlement-confirmed callbacks. ADR: `docs/adr/unified-settlement-hub.md`.
