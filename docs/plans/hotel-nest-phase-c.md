# Hotel Nest Phase C — native controllers

Phase C is not in the safety-net PR. This is the batch plan only.

## What is already done

`era-hotel-pms/nest/native/controllers/` has 397 controller files. After batch 13 (2026-12-10) none of them still start with the lifted header or call `enterHotelStaff`. `infotour_promo` was the extra file beyond the 32 named below. The boot follow-up is closed: session, agency session, `api-utils`, and the module gate no longer import `next/*`. Nest reads `nestHttpFrame` or an explicit cookie and header bag. App Router pages that need the same read import `src/lib/auth/next-request.ts`, which stays outside the Nest graph.

`/api` is served by Nest (`nest/main.ts`). Next middleware no longer sees those requests. Default-deny, the agency cookie gate, and placement 423 are the global guards in `HotelNativeModule`.

## Rules for every batch

- One domain per PR, about 40 controllers. A domain that is a little over 40 stays one PR. Do not mix domains to hit the number.
- Keep the URL, status codes, and JSON shape. Call the existing `src/lib` service. Do not move domain logic into the controller.
- Staff routes: `HotelStaffGuard`, `@Staff()`, `withHotelTenant`. Other kinds stay on `hotelAuthKind` in `public-api.manifest.ts` (agency, service token, POS bridge, webhook, cron, IBE, public).
- Validate bodies with zod in the handler. No `ValidationPipe`, no class-validator.
- `@Res()` only for a cookie or a binary body. Errors go through `HotelExceptionFilter`.
- Do not import `next/*` from `nest/**`. Do not add an audit-exempt path.
- After the batch: `npm run typecheck:nest` (update `nest/typecheck-baseline.txt` only when the diagnostic set really changed) and the hotel jest files that touch that domain. `--maxWorkers=2`.
- Acceptance closeout in the same PR: no new Scaffold ✅, no Pilot or sell change, unless that batch changes a behaviour the matrices already name.

## Batches

Counts are controller files on `dev` after the safety-net port. Pilots in a batch are already done; convert only the lifted files.

| Batch | Domain | Files | Notes |
|------:|--------|------:|-------|
| 1 | Reservations | 44 | `reservations*` including check-in, check-out, pricing, pax. Empty POST bodies must stay `{}` options, not `""`. |
| 2 | Guests | 32 | `guests*`. PII stays a `globalPersonId`. |
| 3 | Admin access and rates | 39 | `admin*`. Ops-wipe already receives the staff session; do not drop that argument. |
| 4 | Housekeeping and duty | 30 | `housekeeping*` (25) + `duty-schedules*` (5). |
| 5 | Reports | 22 | `reports*`. PDF/XLSX/ZIP keep `sendBytes`. |
| 6 | Master data and hotel profile | 24 | Done 2026-12-10. `master_lookups` list was already native. The other 23 lifted files are native Nest. Logo GET still uses `sendBytes`. |
| 7 | Folios, cash, settlement | 30 | Done 2026-12-10. Native Nest. Charge pay still passes the audit header bag and cashier label. `POST /api/settlement/pending` stays pos-bridge. |
| 8 | Distribution, agency, companies | 29 | Done 2026-12-10. Native Nest. `/api/agency/*` stays agency-token auth. A staff cookie still does not open it. |
| 9 | Integrations and internal | 32 | Done 2026-12-10. Native Nest. `/api/internal/v1` stays service-token or bridge-secret. A staff cookie does not open it. |
| 10 | Tours, POS, PMS, procedures | 27 | Done 2026-12-10. Native Nest. Tour pay still opens the cash shift from the session. `/api/pos/room-charge` and `/api/pms/*` stay pos-bridge. |
| 11 | Auth, public, cron, night audit | 27 | Done 2026-12-10. Native Nest. Login, logout, and SSO stay public. Cron stays cron-secret; windows unchanged; rejected secret stays text 401. IBE CORS stays on the response. `GET /api/auth/login` keeps `describeLoginHostBinding`. Night audit stays staff. `locale`, `health`, and `loyalty_balance` were already native. |
| 12 | Banquets, FO, groups, rooms | 29 | Done 2026-12-10. Native Nest on HotelStaffGuard. `rooms` list was already native. Banquet and group creates stay 201. |
| 13 | Remaining desks | 33 | Done 2026-12-10. Native Nest. The 32 named files plus `infotour_promo`. Staff desks use `HotelStaffGuard`. `POST /api/service/guest-request` stays public (`SERVICE_GUEST_TOKEN` stays `process.env`). `PUT /api/service/recurring` stays cron-secret (`SERVICE_CRON_SECRET` name only). Guest-app token routes stay bearer checks; staff link/unlink use a method guard. Import still calls `assertHotelImportAccess(hotelNestSession(...))` and `readNestForm`. VÖEN preview still passes the request URL. No lifted controller remains. |

## Done when

Every lifted file is gone, `nest/main.ts` does not reach `next/*` (`__tests__/nest-http/next-free-import-graph.spec.ts`), and `npm run typecheck:nest` matches the baseline.
