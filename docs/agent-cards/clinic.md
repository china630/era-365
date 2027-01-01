# clinic agent card
<!-- agent-scope
owns:
  - era-clinic/**
shared_read_only:
  - packages/satellite-kit/**
  - packages/era-contracts/**
allow_with_note:
  - docs/module-maps/clinic.md
  - docs/acceptance/**
  - docs/coverage/clinic.md
  - docs/module-maps/clinic/**
-->
## Identity
`era-clinic` · public **3203** · Nest **13203** · Next **23203** · DB `era_clinic` · clinical operations.
## Owns
`app/` pages, `src/` domain, `nest/` HTTP, `prisma/` schema, `messages/` az/ru/en, `__tests__/`, `scripts/`.
## Never touch
Other satellites, `packages/*` unless this card owns them or the task says so, `.github/`, `docker*`, `.cursor/hooks*`, deploy scripts, any `.env*`.
## Entry points
Pages in `app/`. Handlers in `nest/generated` and `nest/native` when present. i18n `messages/az.json`, `messages/ru.json`, `messages/en.json`. Prisma names: Tenant, Outlet, PatientRef, Practitioner, PractitionerScheduleRule, Visit, PaidVisitEntitlement. Paid-visit window: `POST /api/paid-doctor-visits`, `GET /api/paid-visit-entitlements`, `/reports/expired-paid-visits`.
## Contracts
LIS and lab orders stay in this app. Connector bootstrap uses orchestrator resolve. ADR `docs/adr/clinic/lab/lis-device-type-and-sample.md`.
## Commands
`npm test`, `npm run lint`, `npm run build`, `npm run db:generate`. Mocked UI from repo root: `npm run qa:ui -- --project=clinic`. Cloud profile `clinic` or `none`.
## Invariants
- Every tenant table has `organizationId`.
- Person PII stays in MDM (`globalPersonId` here).
- Visible strings exist in az, ru, and en.
## Pitfalls
- Not paused in `scripts/ci-cd-pause.mjs`.
- `tsconfig.json` excludes `nest` from the Next program.
- `app/api` route modules are gone; tests call `nest/generated`.
## Long map
`docs/module-maps/clinic.md`: Sidebar navigation (role + preset lens); Ops (preset `outpatient`); Preset `sanatorium_clinical`; Preset `inpatient_day`.
Coverage rows: `docs/coverage/clinic.md` (this satellite only; index `docs/COVERAGE_MATRIX.md`).
