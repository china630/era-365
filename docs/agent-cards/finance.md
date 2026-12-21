# finance agent card
<!-- agent-scope
owns:
  - era-finance-core/**
shared_read_only:
  - packages/satellite-kit/**
  - packages/era-contracts/**
allow_with_note:
  - docs/module-maps/finance-core.md
  - docs/acceptance/**
  - docs/coverage/finance.md
-->
## Identity
`era-finance-core` · web **3100** · API **4100** · DB `era_finance` · ledger, documents, HR tax.
## Owns
`apps/web`, `apps/api`, `packages/database`, `packages` workspace libs, `scripts/`.
## Never touch
Other satellites, `packages/*` unless this card owns them or the task says so, `.github/`, `docker*`, `.cursor/hooks*`, deploy scripts, any `.env*`.
## Entry points
Nest API `apps/api`. Web `apps/web`. Prisma `packages/database/prisma`. Prisma names: Organization, TemplateAccount, TemplatePostingRole, OrganizationPostingRole, AccountBalance, AuditChainEpoch. Audit epoch open: `scripts/audit-epoch-open.ts --target finance`.
## Contracts
Control-plane token and SSO from orchestrator. ADR `docs/adr/finance-trade-credit-control.md`.
## Commands
`npm run db:generate`, `npm run db:migrate:deploy`, `npm run build`. API tests use workspace `@erafinance/api` (see CI). Cloud profile `finance`.
## Invariants
- Ledger postings stay in one transaction.
- Tenant filters on raw SQL.
- Migrations are create-only.
## Pitfalls
- `npm run db:push` exists; do not use it.
- Integration tests need the finance profile and Redis.
## Long map
`docs/module-maps/finance-core.md`: Accounting / GL; AuthZ / RBAC (Wave 5); Trade credit (Phase 0–2 domain API); HR / workforce (Finance mirror).
Coverage rows: `docs/coverage/finance.md` (this satellite only; index `docs/COVERAGE_MATRIX.md`).
