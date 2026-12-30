# era-hotel-pms Nest routes without staff session

Staff handlers use `HotelStaffGuard` + `withHotelTenant` on the session payload. Only the routes below may run without staff ALS. Service auth (Bearer satellite token, POS bridge secret, cron secret, IBE publishable key) is separate.

| Area | Wrapper | Examples |
|------|---------|----------|
| Health | `withHotelPublicHttp` | `GET /api/health` |
| Staff auth entry | `withHotelPublicHttp` / `withHotelOptionalStaffHttp`; successful login runs follow-up in `runInSatelliteTenant(auth.organizationId, …)`; failures use `staffLoginFailureJsonBody` + HTTP status (not bare `{ error }`); refresh uses `withHotelPublicHttp` + org-scoped `prismaStaffUserSubOrControlPlane` | `POST/GET /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/refresh`, `POST /api/auth/sso/exchange`, `POST /api/auth/agency-sso/exchange` |
| Refresh (refresh cookie only) | `withHotelPublicHttp` — kit `handleSatelliteStaffRefreshRequest` binds tenant from refresh JWT | `POST /api/auth/refresh` |
| Guest app | domain `runWithSatelliteTenant` from token/org in ops | `GET/POST /api/guest-app/*` (see allowlist) |
| Agency portal | `withHotelPublicHttp` + `requireAgencyPortalSession` then handler `runInSatelliteTenant(session.organizationId, …)` | `GET/POST /api/agency/*` |
| Public IBE / site | `withHotelPublicHttp` + `resolveIbeTenant` / slug lookup (awaited pool scan) then `runInSatelliteTenant` | `POST /api/public/v1/*`, `GET /api/public/site/:slug/*` |
| Finance / placement S2S | `withHotelPublicHttp` + explicit tenant in handler (`runInSatelliteTenant`, pool scan, optional header) | `POST /api/internal/v1/*`, `POST /api/integration/*` |
| POS bridge (F&B) | `withHotelPublicHttp` + `assertPosBridgeOrPermission` returns org; handler `runInSatelliteTenant` (staff cookie or bridge secret + header) | `GET/POST /api/pms/*`, `GET/POST /api/settlement/pending`, `POST /api/pos/room-charge` |
| Cron | `withHotelPublicHttp` + `runCronForEachTenant` | `POST /api/cron/*` |
| Elektraweb bridge | `withHotelPublicHttp` + `authenticateBridgeRequest` / staff `login` then handler `runInSatelliteTenant` | `POST /api/integrations/elektraweb-bridge*` |
| Kit platform routes | `withHotelOptionalStaffHttp` in `nest/kit-api.controller.ts` | billing-status, runtime-config, organization/bind, support BFF |

Nurse / staff tablets use `POST /api/auth/login` (staff session), not a separate anonymous PIN route at the hotel edge.

## Guard (`check:nest-request-tenant`)

`withHotelPublicHttp` and `withHotelOptionalStaffHttp` are **not** strict wrappers. Each handler that touches tenant data must call a recognized tenant opener (`runInSatelliteTenant`, `enterRequestTenant`, `assertPosBridgeOrPermission`, `authenticateBridgeRequest`, `handleSatelliteStaffRefreshRequest`, cron fan-out, etc.) or be allowlisted with a reason.

## Webhooks without per-org contract (SHARED open items)

| Route | Org resolution | Status |
|-------|----------------|--------|
| `POST /api/integrations/ota/:channel` | Single global `ERA_OTA_WEBHOOK_SECRET`; no property → org mapping in payload | **Open** — use `POST /api/integrations/channex/webhook` (property_id → binding) or add per-channel binding before SHARED prod |
| `POST /api/integration/erp/inbound` | Pool scan by `invoiceRef` → fiscal document | Resolved in handler after auth |
| `POST /api/integration/gl-status` | Pool scan by document id / invoice number | Resolved in handler after auth |
| `POST /api/integrations/minibar-sensor` | Pool scan by `roomNumber` (409 if ambiguous) | Resolved in handler after auth |
| `POST /api/service/guest-request` | Pool scan by **`roomNumber`** (required on SHARED; 409 if ambiguous) | Resolved in handler via `runInSatelliteTenant` — no org header |
| `POST /api/internal/v1/city-ledger/payment-applied` | Pool scan by `folioId` after Finance token check (header optional) | Resolved in handler |