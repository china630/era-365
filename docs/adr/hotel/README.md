# ERA Hotel PMS — ADR index

| Subsystem | Folder | Focus |
|-----------|--------|--------|
| Front Office | [fo/](./fo/) | Reservations, check-in/out, folio desk, MRZ, stays, ElektraWeb folio post |
| Cashier / payments | [cashier/](./cashier/) | City ledger, revenue codes, BAR vs package, agency money, e-qaimə boundary |
| Shared hotel | [common/](./common/) | RBAC, housekeeping, OTA, ElektraWeb import, modules, integrations |

Competitive gap closure: [`docs/archive/competitors/hotel-competitive-gap-closure.md`](../../archive/competitors/hotel-competitive-gap-closure.md) (reference only).

## Files

### fo

- [hotel-booking-hierarchy.md](./fo/hotel-booking-hierarchy.md) (5.4 KB)
- [hotel-clinic-lifecycle-outbox.md](./fo/hotel-clinic-lifecycle-outbox.md) (2.2 KB)
- [hotel-deferred-corporate-checkout.md](./fo/hotel-deferred-corporate-checkout.md) (6.4 KB)
- [hotel-elektraweb-reverse-folio-post.md](./fo/hotel-elektraweb-reverse-folio-post.md) (11.7 KB)
- [hotel-ereg-v2-portal.md](./fo/hotel-ereg-v2-portal.md) (6.9 KB)
- [hotel-fo-business-day-checkin-out.md](./fo/hotel-fo-business-day-checkin-out.md) (4.4 KB)
- [hotel-fo-screen-chain.md](./fo/hotel-fo-screen-chain.md) (10.5 KB)
- [hotel-folio-desk.md](./fo/hotel-folio-desk.md) (11.0 KB)
- [hotel-guest-pii-ops-cache.md](./fo/hotel-guest-pii-ops-cache.md) (5.7 KB)
- [hotel-guest-tours.md](./fo/hotel-guest-tours.md) (3.5 KB)
- [hotel-mrz-az-fin.md](./fo/hotel-mrz-az-fin.md) (3.5 KB)
- [hotel-mrz-preview-zoom.md](./fo/hotel-mrz-preview-zoom.md) (2.1 KB)
- [hotel-reservation-card-and-party-ops.md](./fo/hotel-reservation-card-and-party-ops.md) (34.2 KB)
- [hotel-sanatorium-sellable-packages.md](./fo/hotel-sanatorium-sellable-packages.md) (4.2 KB)
- [hotel-shared-twin-assignment.md](./fo/hotel-shared-twin-assignment.md) (10.3 KB)
- [hotel-stay-amendment-and-pricing.md](./fo/hotel-stay-amendment-and-pricing.md) (8.4 KB)
- [hotel-transfer-tour-stay-lifecycle.md](./fo/hotel-transfer-tour-stay-lifecycle.md) (5.0 KB)

### cashier

- [hotel-agency-commission-payable.md](./cashier/hotel-agency-commission-payable.md) (2.2 KB)
- [hotel-agency-portal.md](./cashier/hotel-agency-portal.md) (3.9 KB)
- [hotel-agency-vs-company-profiles.md](./cashier/hotel-agency-vs-company-profiles.md) (1.9 KB)
- [hotel-b2b-sales-contracts.md](./cashier/hotel-b2b-sales-contracts.md) (5.8 KB)
- [hotel-bar-accounting-vs-package-sell.md](./cashier/hotel-bar-accounting-vs-package-sell.md) (7.1 KB)
- [hotel-city-ledger-and-fo-money.md](./cashier/hotel-city-ledger-and-fo-money.md) (8.2 KB)
- [hotel-early-checkout-unused-nights.md](./cashier/hotel-early-checkout-unused-nights.md) (2.4 KB)
- [hotel-eqaime-readonly-boundary.md](./cashier/hotel-eqaime-readonly-boundary.md) (0.8 KB)
- [hotel-revenue-code-resolution.md](./cashier/hotel-revenue-code-resolution.md) (7.2 KB)
- [hotel-room-payer-and-commission-basis.md](./cashier/hotel-room-payer-and-commission-basis.md) (2.8 KB)
- [hotel-vouchers-promotions-certificates.md](./cashier/hotel-vouchers-promotions-certificates.md) (3.3 KB)

### common

- [hotel-auto-pricing-production-calendar.md](./common/hotel-auto-pricing-production-calendar.md) (1.5 KB)
- [hotel-channel-manager-pack.md](./common/hotel-channel-manager-pack.md) (8.6 KB)
- [hotel-child-pricing-bands.md](./common/hotel-child-pricing-bands.md) (1.4 KB)
- [hotel-department-duty-schedules.md](./common/hotel-department-duty-schedules.md) (3.4 KB)
- [hotel-domain-permissions-and-rbac.md](./common/hotel-domain-permissions-and-rbac.md) (7.8 KB)
- [hotel-dynamic-rate-plans.md](./common/hotel-dynamic-rate-plans.md) (3.9 KB)
- [hotel-elektraweb-import.md](./common/hotel-elektraweb-import.md) (9.8 KB)
- [hotel-elektraweb-live-bridge.md](./common/hotel-elektraweb-live-bridge.md) (6.6 KB)
- [hotel-housekeeping-nafta-ops.md](./common/hotel-housekeeping-nafta-ops.md) (5.7 KB)
- [hotel-master-data-retire-policy.md](./common/hotel-master-data-retire-policy.md) (3.9 KB)
- [hotel-module-taxonomy.md](./common/hotel-module-taxonomy.md) (2.9 KB)
- [hotel-nest-native-controllers.md](./common/hotel-nest-native-controllers.md) (1.7 KB)
- [hotel-occupancy-and-load-pricing-flags.md](./common/hotel-occupancy-and-load-pricing-flags.md) (1.5 KB)
- [hotel-ota-adapter-strategy.md](./common/hotel-ota-adapter-strategy.md) (3.0 KB)
- [hotel-tourism-registry-gateway.md](./common/hotel-tourism-registry-gateway.md) (0.8 KB)
- [hotel-year-end-calendar.md](./common/hotel-year-end-calendar.md) (2.7 KB)

