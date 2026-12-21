# bank agent card
<!-- agent-scope
owns:
  - era-bank/**
shared_read_only:
  - packages/satellite-kit/**
  - packages/era-contracts/**
allow_with_note:
  - docs/module-maps/bank.md
  - docs/acceptance/**
  - docs/coverage/bank.md
-->
## Identity
`era-bank` · public **3210** · Nest **13210** · Next **23210** · DB `era_bank` · banking UI and BFF. No ledger.
## Owns
`app/` pages, `src/` domain, `nest/` HTTP, `prisma/` schema, `messages/` az/ru/en, `__tests__/`, `scripts/`.
## Never touch
Other satellites, `packages/*` unless this card owns them or the task says so, `.github/`, `docker*`, `.cursor/hooks*`, deploy scripts, any `.env*`.
## Entry points
Pages in `app/`. Handlers in `nest/generated` and `nest/native` when present. i18n `messages/az.json`, `messages/ru.json`, `messages/en.json`. Prisma names: OpsRole, OpsUser, OpsSession, OpsActionLog, SatelliteAuditLog.
## Contracts
BFF to `era-bank-core` on **4300**. Gate `industry_banking`. ADR scope is not a full commercial bank.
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
`docs/module-maps/bank.md`: Auth; Ops UI; Internal (orchestrator Sync); Platform billing status.
Coverage rows: `docs/coverage/bank.md` (this satellite only; index `docs/COVERAGE_MATRIX.md`).
