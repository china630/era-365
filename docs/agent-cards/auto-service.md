# auto-service agent card
<!-- agent-scope
owns:
  - era-auto-service/**
shared_read_only:
  - packages/satellite-kit/**
  - packages/era-contracts/**
allow_with_note:
  - docs/module-maps/auto-service.md
  - docs/acceptance/**
  - docs/coverage/auto-service.md
-->
## Identity
`era-auto-service` · public **3208** · Nest **13208** · Next **23208** · DB `era_auto_service` · workshop orders.
## Owns
`app/` pages, `src/` domain, `nest/` HTTP, `prisma/` schema, `messages/` az/ru/en, `__tests__/`, `scripts/`.
## Never touch
Other satellites, `packages/*` unless this card owns them or the task says so, `.github/`, `docker*`, `.cursor/hooks*`, deploy scripts, any `.env*`.
## Entry points
Pages in `app/`. Handlers in `nest/generated` and `nest/native` when present. i18n `messages/az.json`, `messages/ru.json`, `messages/en.json`. Prisma names: Tenant, Outlet, CustomerVehicle, WorkOrder, WorkOrderLaborLine.
## Contracts
SSO and events through `@era/satellite-kit` and `@era/contracts`. No imports of other `era-*` apps. ADR `docs/adr/saas-request-tenant-and-vendor-bridges.md`.
## Commands
`npm test`, `npm run lint`, `npm run build`, `npm run db:generate`. PC: `--maxWorkers=2`, no `next build` unless asked. Cloud profile `none`.
## Invariants
- Every tenant table has `organizationId`.
- Person PII stays in MDM (`globalPersonId` here).
- Visible strings exist in az, ru, and en.
## Pitfalls
- Paused for CI tests and droplet recreate (`scripts/ci-cd-pause.mjs`). GHCR image is still built.
- `tsconfig.json` excludes `nest` from the Next program.
- `app/api` route modules are gone; tests call `nest/generated`.
## Long map
`docs/module-maps/auto-service.md`: Platform billing status.
Coverage rows: `docs/coverage/auto-service.md` (this satellite only; index `docs/COVERAGE_MATRIX.md`).
