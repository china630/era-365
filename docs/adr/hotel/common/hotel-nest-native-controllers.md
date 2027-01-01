# ADR: Hotel Nest native controllers

## Status

Draft — 2026-12-06. Pilots only. The lifted controllers stay until a later conversion. This does not change sell, Pilot, or Gate.

## Decision

1. New hotel HTTP handlers go in `era-hotel-pms/nest/native/controllers/` and are registered on `HotelNativeModule`. They call the existing `src/lib` services. URLs, permission checks, and JSON shapes stay as they are.
2. Staff routes use `HotelStaffGuard` and `@Staff()`. Domain work runs inside `withHotelTenant(session, fn)`. `HotelExceptionFilter` is global: `HttpException` is passed through, everything else goes through `describeRouteError`.
3. Do not use `@Res()` except when the response sets a cookie or is binary. Do not import `next/*` from `nest/**` or from any module `nest/main.ts` loads. Staff and agency reads take explicit readers or `nestHttpFrame`. App Router uses `src/lib/auth/next-request.ts`. `describeRouteError` does not import `next/server`. Do not call `prisma` from a controller. Do not call `getSecret` at module scope.
4. Validation stays zod in the handler, the same as clinic and construction. Rule `40-api-nest-express.mdc` says zod and not a global `ValidationPipe`.
5. `tsx` still runs `nest/main.ts` in production (no compile step). Cold start parses every controller. Recorded, not changed.
6. Hotel has no audit-exempt column. Do not add one in the Nest cutover. The interceptor skip list stays as it is.

## Pilots

`health`, `locale` (cookie, `@Res({ passthrough: true })`), `loyalty_balance`, `master_lookups`, `notifications`, `notifications_unread-count`, `rooms`.

## Related

- [industry-satellite-api-nest-migration.md](../../industry-satellite-api-nest-migration.md)
- [clinic-nest-native-controllers.md](../../clinic/common/clinic-nest-native-controllers.md)
