# bank-core agent card
<!-- agent-scope
owns:
  - era-bank-core/**
shared_read_only:
  - packages/era-contracts/**
allow_with_note:
  - docs/acceptance/**
  - docs/coverage/bank-core.md
-->
## Identity
`era-bank-core` · API **4300** · DB `era_bank_core` · headless posting engine. No public web port.
## Owns
`apps/api`, `packages/database`, `doc/`, `tools/`.
## Never touch
Other satellites, `packages/*` unless this card owns them or the task says so, `.github/`, `docker*`, `.cursor/hooks*`, deploy scripts, any `.env*`.
## Entry points
Nest `apps/api`. Prisma `packages/database`. Prisma names: BankInstitutionConfig, GlAccount, SystemGlConfig, Branch, BranchLimit, BankCustomer (`voen_cipher`, `voen_blind_index`). Re-encrypt: `scripts/pii-reencrypt.ts --target bank-core`.
## Contracts
Called by `era-bank` BFF. Not a full retail bank product. ADR under `docs/adr/` for banking scope.
## Commands
`npm test`, `npm run db:generate`, `npm run build`. Cloud profile `build`. `--maxWorkers=2`.
## Invariants
- Money state lives here, not in `era-bank`.
- Fixtures stay under `apps/api/__fixtures__`.
## Pitfalls
- Not listed in `scripts/ci-cd-pause.mjs`.
- Do not describe this engine as a complete commercial bank.
## Long map
No long module map: `docs/module-maps/bank-core.md` is a stub. Use the code under `era-bank-core/`.
Coverage rows: `docs/coverage/bank-core.md` (this satellite only; index `docs/COVERAGE_MATRIX.md`).
