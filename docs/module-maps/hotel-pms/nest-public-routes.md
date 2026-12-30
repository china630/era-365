# era-hotel-pms Nest routes without staff session

Staff handlers use `HotelStaffGuard` + `withHotelTenant` on the session payload. Only the routes below may run without staff ALS. Service auth (Bearer satellite token, POS bridge secret, cron secret, IBE publishable key) is separate.

| Area | Wrapper | Examples |
|------|---------|----------|
| Health | `withHotelPublicHttp` | `GET /api/health` |
| Staff auth entry | `withHotelPublicHttp` / `withHotelOptionalStaffHttp` | `POST/GET /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/sso/exchange`, `POST /api/auth/agency-sso/exchange` |
| Refresh (refresh cookie only) | `withHotelPublicHttp` — kit `handleSatelliteStaffRefreshRequest` binds tenant from refresh JWT | `POST /api/auth/refresh` |
| Guest app | domain `runWithSatelliteTenant` from token/org in ops | `GET/POST /api/guest-app/*` (see allowlist) |
| Agency portal | `withHotelPublicHttp` + `enterSatelliteTenant` in `requireAgencyPortalSession` | `GET/POST /api/agency/*` |
| Public IBE / site | `withHotelPublicHttp` + `resolveIbeTenant` / site slug | `POST /api/public/v1/*`, `GET /api/public/site/:slug/*` |
| Finance / placement S2S | `withHotelPublicHttp` + `runInSatelliteTenant` / `enterRequestTenant` | `POST /api/internal/v1/*`, `POST /api/integration/*` |
| POS bridge (F&B) | `withHotelPublicHttp` + `assertPosBridgeOrPermission` stamps `x-era-organization-id` | `GET /api/pms/*` |
| Cron | `withHotelPublicHttp` + `runCronForEachTenant` | `POST /api/cron/*` |
| Elektraweb bridge | `withHotelPublicHttp` + bridge secret / policy | `POST /api/integrations/elektraweb-bridge*` |
| Kit platform routes | `withHotelOptionalStaffHttp` in `nest/kit-api.controller.ts` | billing-status, runtime-config, organization/bind, support BFF |

Nurse / staff tablets use `POST /api/auth/login` (staff session), not a separate anonymous PIN route at the hotel edge.