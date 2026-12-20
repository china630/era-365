# fnb agent card
<!-- agent-scope
owns:
  - era-fnb-pos/**
shared_read_only:
  - packages/satellite-kit/**
  - packages/era-contracts/**
allow_with_note:
  - docs/module-maps/fnb-pos.md
  - docs/acceptance/**
  - docs/coverage/fnb.md
-->
## Identity
`era-fnb-pos` · public **3202** · Nest **13202** · Next **23202** · DB `era_fnb_pos` · food and beverage POS.
## Owns
`app/` pages, `src/` domain, `nest/` HTTP, `prisma/` schema, `messages/` az/ru/en, `__tests__/`, `scripts/`.
## Never touch
Other satellites, `packages/*` unless this card owns them or the task says so, `.github/`, `docker*`, `.cursor/hooks*`, deploy scripts, any `.env*`.
## Entry points
Pages in `app/`. Handlers in `nest/generated` and `nest/native` when present. Desktop device API: `nest/native/controllers/desktop_v1.ts` (`/api/fnb/desktop/v1/*`, including 2.1 floor/staff/pin/card/printer-binding/ops, 2.3 kds/stream/print-relay, and 2.4 shift/x-report/day-close/update-manifest). Staff cards: `/pin`, `/admin/roster`, `POST /api/auth/card`. i18n `messages/az.json`, `messages/ru.json`, `messages/en.json`. Prisma names: Outlet, DeliveryInboxOrder, PosHall, PosTable, TableReservation, FnbDesktopDevice, FnbPrinter, FnbPrinterBinding, FnbPrintRoute, PosCashDrop.
## Contracts
SSO and events through `@era/satellite-kit` and `@era/contracts`. No imports of other `era-*` apps. ADR `docs/adr/saas-request-tenant-and-vendor-bridges.md`.
## Commands
`npm test`, `npm run lint`, `npm run build`, `npm run db:generate`. PC: `--maxWorkers=2`, no `next build` unless asked. Cloud profile `none`.
## Invariants
- Every tenant table has `organizationId`.
- Person PII stays in MDM (`globalPersonId` here).
- Visible strings exist in az, ru, and en.
## Pitfalls
- Not paused in `scripts/ci-cd-pause.mjs`.
- `tsconfig.json` excludes `nest` from the Next program.
- `app/api` route modules are gone; tests call `nest/generated`.
## Long map
`docs/module-maps/fnb-pos.md`: Platform billing status.
Coverage rows: `docs/coverage/fnb.md` (this satellite only; index `docs/COVERAGE_MATRIX.md`).
