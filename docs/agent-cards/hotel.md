# hotel agent card
<!-- agent-scope
owns:
  - era-hotel-pms/**
shared_read_only:
  - packages/satellite-kit/**
  - packages/era-contracts/**
allow_with_note:
  - docs/module-maps/hotel-pms.md
  - docs/module-maps/hotel-ui.md
  - docs/acceptance/**
  - docs/coverage/hotel.md
  - docs/module-maps/hotel-pms/**
-->
## Identity
`era-hotel-pms` · public **3201** · Nest **13201** · Next **23201** · DB `era_hotel_pms` · property management.
## Owns
`app/` pages, `src/` domain, `nest/` HTTP, `prisma/` schema, `messages/` az/ru/en, `__tests__/`, `scripts/`.
## Never touch
Other satellites, `packages/*` unless this card owns them or the task says so, `.github/`, `docker*`, `.cursor/hooks*`, deploy scripts, any `.env*`.
## Entry points
Pages in `app/`. Handlers in `nest/generated` and `nest/native` when present. i18n `messages/az.json`, `messages/ru.json`, `messages/en.json`. Prisma names: HotelProfile, Role, User, HotelLookup, RoomView, HotelApiKey, HotelWebhookEndpoint, HotelWebhookDelivery, HotelKeycardAck, HotelPaymentProviderConfig, HotelPaymentIntent. Settings: `/settings/open-api`, `/settings/payments`.
## Contracts
Front-office and housekeeping ops. SSO via kit. ADR `docs/adr/hotel/fo/hotel-booking-hierarchy.md`.
## Commands
`npm test`, `npm run lint`, `npm run build`, `npm run db:generate`. Cloud profile `none`. Do not `npm run db:push`.
## Invariants
- Every tenant table has `organizationId`.
- Person PII stays in MDM (`globalPersonId` here).
- Visible strings exist in az, ru, and en.
## Pitfalls
- Not paused in `scripts/ci-cd-pause.mjs`.
- `tsconfig.json` excludes `nest` from the Next program.
- `app/api` route modules are gone; tests call `nest/generated`.
## Long map
`docs/module-maps/hotel-pms.md`: Menu IA canon; hotel_housekeeping (tenant deepen — coded, not SHIPPED); Front office chain; hotel_distribution (H-BL-30).
Coverage rows: `docs/coverage/hotel.md` (this satellite only; index `docs/COVERAGE_MATRIX.md`).
