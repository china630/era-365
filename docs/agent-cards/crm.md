# crm agent card
<!-- agent-scope
owns:
  - era-crm/**
shared_read_only:
  - packages/satellite-kit/**
  - packages/era-contracts/**
  - packages/integrations-kit/**
allow_with_note:
  - docs/module-maps/crm.md
  - docs/acceptance/**
  - docs/coverage/crm.md
-->
## Identity
`era-crm` · public **3207** · Nest **13207** · Next **23207** · DB `era_crm` · CRM.
## Owns
`app/` pages, `src/` domain, `nest/` HTTP, `prisma/` schema, `messages/` az/ru/en, `__tests__/`, `scripts/`.
## Never touch
Other satellites, `packages/*` unless this card owns them or the task says so, `.github/`, `docker*`, `.cursor/hooks*`, deploy scripts, any `.env*`.
## Entry points
Pages in `app/`. Handlers in `nest/generated` and `nest/native` when present. i18n `messages/az.json`, `messages/ru.json`, `messages/en.json`. Prisma names: Tenant, CrmLookup, Outlet, Lead, SelectionPackage.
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
- **Do not run `npm run nest:generate` in `era-crm`:** it only sees the five Next BFF auth proxies and overwrites hand-maintained `nest/generated/*` + shrinks `register.ts`. Nest controllers are curated in-repo for the full CRM surface.
## Long map
`docs/module-maps/crm.md`: Platform billing status.
Coverage rows: `docs/coverage/crm.md` (this satellite only; index `docs/COVERAGE_MATRIX.md`).
