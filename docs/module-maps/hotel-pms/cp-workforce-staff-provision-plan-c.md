## CP workforce staff provision (Plan C)

| Route | API | Role |
|-------|-----|------|
| (event consumer) | `POST /api/integration/staff-provision` | `enterRequestTenant`; scrypt User hash; keyed on `cpEmploymentId` |
| (internal bind) | `GET/POST /api/internal/v1/organization/bind` | Orchestrator Sync — persist deployment `organizationId` (ADR satellite-organization-bind) |
| (clinic cutover glue) | `GET /api/internal/v1/stays/by-external-ref` | Clinic `#21` — Elektraweb RESID/RESNAMEID → `Guest.globalPersonId` (Bearer event token) |
| (revenue catalog) | `GET /api/internal/v1/revenue-codes` | Active `RevenueCode` `code` + `name` for department satellites (Bearer event token) |
| (consumption journal) | `POST /api/internal/v1/consumption` | Clinic consumables for the night-audit quantity lines. Same bearer token. A closed business date lands on the open day. |
| (open business day) | `GET /api/internal/v1/business-date?organizationId=` | Open hotel business day for department-clinic consumables. Same bearer token. |
| (folio received) | `POST /api/internal/v1/folio-charges/received` | Clinic check-in marks the existing folio line received. Lookup accepts the shared key and an old `pay-` prefix |
| (clinic checkout) | `GET /api/reservations/[id]/clinic-checkout` | Medical rate only. Proxies clinic stay procedures; planned paid lines block checkout |
| (checked-out fact) | `POST /api/internal/v1/reservations/checked-out` | Clinic cron asks which reservation ids are already CHECKED_OUT |
| (clinic stay sync) | `POST /api/internal/v1/reservations/clinic-sync` | In-house medical guests plus which of the clinic's open stays are CHECKED_OUT. Bearer event token. ADR hotel-clinic-lifecycle-outbox |
| (old held rows) | `POST /api/reservations/[id]/deposits/apply` | Moves existing HELD rows once onto a blue room payment. New money is not written there. The cashier returns a remainder from the blue line |
| Medical SKU dual-run (HOT-PKG-02) | `medical-package-resolve.service` + `GET /api/clinic-program-codes` + `reservation-notes` import + bridge note upsert; stamp `ReservationGuest.medicalPackageCode` | Extra Req `ERA-PKG` / agency → clinic `programCode`; not EW Rate Code. Guest column uses the clinic template list when the clinic answers; the four SKUs are the fallback. A clinic template on an Infotur tariff stamps that code. FO: `doc/nafta/ERA-PKG-FO-CHEATSHEET.md` |
| Composed package sell (HOT-PKG-03) | `nafta-package-compose.service` + `syncComposedDailyRates`; `STANDART_COMPANION` pricing component (96); night audit on resolved SKU; FO reservation card pricing tab `packageCompose` | Wave D; not SHIPPED |
| Per-pax lifecycle (HOT-PKG-04) | check-in **N events** per `ReservationGuest` (`programCode` + `paxKey` + `globalPersonId`); each event is a `clinic_lifecycle_outbox` row retried until ack; clinic opens one episode per pax | Wave E; share rooms stay two reservations |
| (clinic cutover glue) | `GET /api/internal/v1/guests/by-identity` | Clinic `#21` — name + birthDate + optional phone → `Guest.globalPersonId` |
| (placement slice) | `POST /api/internal/v1/placement/export-slice`, `…/import-slice`, `GET/POST …/preflight` | OrgFullSliceV2 (all `organizationId` models via DMMF) + storage stub + migration-hash/disk preflight (AC-CP-TOPO Scaffold ✅ still open) |
| (request org) | `src/lib/request-organization.ts` | SHARED ops stamps: ALS/`requestOrganizationId` (not process bind) |

Policy: hire master = orchestrator CP; hotel admin user create remains secondary seat guard only.
