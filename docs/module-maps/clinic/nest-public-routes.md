# era-clinic Nest routes without staff session

Staff handlers use `withClinicHttp` (= `withClinicStaffHttp`): **401** when `era_clinic_session` is missing. Only the routes below may run without staff ALS. Service auth (Bearer bridge secret, satellite event token, LIS connector token, cron secret) is separate.

| Area | Wrapper | Examples |
|------|---------|----------|
| Health | `withClinicPublicHttp` (allowlisted: `GET /api/ready` only) | `GET /api/health` (exempt), `GET /api/ready` (global migration readiness) |
| Staff auth entry | `withClinicPublicHttp` | `POST/GET /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/sso/exchange` |
| Refresh (refresh cookie only) | kit `handleSatelliteStaffRefreshRequest` (tenant from refresh JWT) | `POST /api/auth/refresh` |
| Guest portal | `withClinicPublicHttp` | `GET /api/portal/session?token=` |
| Public booking (when enabled) | `withClinicPublicHttp` | `GET /api/booking/availability`, `POST /api/booking/appointments` |
| Hotel / placement S2S | `withClinicPublicHttp` + `runInRequestTenant` / body org | `POST /api/integration/*`, `POST /api/internal/v1/placement/*`, `POST /api/internal/v1/procedure-validate`, `GET/POST /api/internal/v1/stay-procedures`, … |
| Cron | `withClinicPublicHttp` + `runCronForEachTenant` | `POST /api/cron/*` |
| Capacity bridge | `withClinicPublicHttp` + `x-clinic-bridge-secret` | `GET/POST /api/capacity/summary` (`x-era-organization-id` on GET) |
| Satellite events ingress | `withClinicPublicHttp` | `POST /api/events/dispatch` |
| Locale cookie | `withClinicPublicHttp` | `POST /api/locale` |
| Catalog / import / lab import | `withClinicPublicHttp` Nest frame + **staff session gate** then `runWithClinicTenant(session, …)` | `POST /api/catalog/sync`, `GET/POST /api/import*`, `POST /api/lab/import`, `GET /api/imaging-phrases` |
| LIS connector edge | *(no staff wrapper — connector HMAC)* | `POST /api/lis/v1/*` (pairing, heartbeat, results) |
| Kit platform routes | `runWithStaffTenantIfPresent` in `nest/kit-routes.ts` | billing-status, runtime-config, organization/bind, support BFF |

Nurse tablet and staff mobile clients use `POST /api/auth/login` (staff session), not a separate anonymous PIN route.