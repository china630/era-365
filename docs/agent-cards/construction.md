# construction agent card
<!-- agent-scope
owns:
  - era-construction/**
shared_read_only:
  - packages/satellite-kit/**
  - packages/era-contracts/**
allow_with_note:
  - docs/module-maps/construction.md
  - docs/acceptance/**
  - docs/coverage/construction.md
-->
## Identity
`era-construction` · public **3206** · Nest **13206** · Next **23206** · DB `era_construction` · projects and estimates.
## Owns
`app/` pages, `src/` domain, `nest/` HTTP, `prisma/` schema, `messages/` az/ru/en, `__tests__/`, `scripts/`.
## Never touch
Other satellites, `packages/*` unless this card owns them or the task says so, `.github/`, `docker*`, `.cursor/hooks*`, deploy scripts, any `.env*`.
## Entry points
Pages in `app/`. Handlers in `nest/generated` and `nest/native` when present. i18n `messages/az.json`, `messages/ru.json`, `messages/en.json`. Prisma names: Tenant, Outlet, Project, EstimatePackage, EstimateDocument.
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
`docs/module-maps/construction.md`: Platform billing status.
Coverage rows: `docs/coverage/construction.md` (this satellite only; index `docs/COVERAGE_MATRIX.md`).
