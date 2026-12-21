## T-52 guest payment adapter

| Route | API | Notes |
|-------|-----|-------|
| `/settings/payments` | `GET/PUT /api/admin/payments/provider` | `SCREEN_SETTINGS`. Provider `MOCK` (default) or `KAPITAL` / `ABB` / `PASHA`. Credentials are a sealed box and are not returned |
| Reservation folio | `GET/POST /api/reservations/:id/payment-intents`, `POST …/:intentId/capture`, `…/void`, `…/refund`, `…/simulate` | `FOLIO_READ` / `FOLIO_PAYMENT`. Modes `PAYMENT_LINK`, `PRE_AUTH`, `CARD_ON_FILE`. Capture posts one idempotent `CARD` folio payment. `simulate` only for `MOCK` |
| `/pay/mock/[intentId]` | `GET/POST /api/public/payments/mock/:intentId` | Public token. Works only while the org provider is `MOCK`. No card form |
| Callback | `POST /api/public/payments/webhook` | `X-ERA-Payment-Signature` over canonical JSON. Live providers throw and do not post |

No PAN, CVV, or track data is accepted or stored. HOT-PAY-01 is API/SCREEN. AC-HOT-PAY stays 🟡. Live banks stay STUB until certification.
