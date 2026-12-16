# data-hub agent card
<!-- agent-scope
owns:
  - era-data-hub/**
  - packages/era-contracts/src/reference-data/**
  - docs/adr/era-data-hub.md
  - docs/REFERENCE_DATA_CONSUMER_AUDIT.md
  - scripts/audit-reference-data.mjs
  - scripts/smoke-data-hub.mjs
  - packages/satellite-kit/src/integration/calendar.client.ts
  - packages/satellite-kit/src/integration/fx-rate.client.ts
shared_read_only:
  - packages/era-contracts/**
allow_with_note:
  - docs/module-maps/data-hub.md
  - docs/acceptance/**
  - docs/coverage/data-hub.md
-->
## Identity
`era-data-hub` · API **4200** · DB `era_data_hub` · reference catalogs (FX, calendar).
## Owns
`apps/api`, `packages/database`, `doc/`. No Next UI.
## Never touch
Other satellites, `packages/*` unless this card owns them or the task says so, `.github/`, `docker*`, `.cursor/hooks*`, deploy scripts, any `.env*`.
## Entry points
Nest `apps/api`. Prisma `packages/database`. Prisma names: CalendarDay, CbarOfficialRate, GlobalCompanyDirectory, BankGlossary, BankBranch.
## Contracts
Consumers use `@era/contracts` reference types and kit clients. ADR `docs/adr/era-data-hub.md`.
## Commands
`npm run db:generate`, `npm run db:migrate:deploy`, `npm run build`. Cloud profile `build`.
## Invariants
- API-only Nest service.
- Catalog rows are not a tenant ops store.
## Pitfalls
- Install finance database package before this app (`file:` link).
## Long map
`docs/module-maps/data-hub.md`.
Coverage rows: `docs/coverage/data-hub.md` (this satellite only; index `docs/COVERAGE_MATRIX.md`).
