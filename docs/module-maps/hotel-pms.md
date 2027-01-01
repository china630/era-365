# era-hotel-pms — module map

Split by area so agents open one part. Content of each part is the original text. Links inside parts point one directory deeper.

<!-- moved from era-hotel-pms/.cursor/rules/era-hotel-pms-module-map.mdc on 2026-12-06; body preserved, links normalized -->

# era-hotel-pms — module map

Entitlement keys: `hotel_distribution`, `hotel_banquets` (see `docs/adr/hotel/common/hotel-module-taxonomy.md`).

**Acceptance SSOT:** [Hotel-Acceptance-System](../acceptance/Hotel-Acceptance-System.md) · [Product-Readiness](../acceptance/Hotel-Product-Readiness-Matrix.md) · [Implementation-Matrix](../acceptance/Hotel-Implementation-Matrix.md) · edition [`docs/editions/hotel.yaml`](../editions/hotel.yaml)

**SaaS Wave 4 cron:** `PUT /api/service/recurring`, `POST /api/cron/auto-bar`, allotment cutoff, email-cron → `runCronForEachTenant` + `byOrganization` (SHARED: orch pool registry in the kit, 503 when unavailable; DEDICATED/ONPREM: process org). SHARED topology is not a sell claim.

## Parts

| Part | KB |
|------|----|
| Menu IA canon | [menu-ia-canon.md](./hotel-pms/menu-ia-canon.md) (0.2 KB) |
| hotel_housekeeping (Nafta deepen — coded, not SHIPPED) | [hotel-housekeeping-nafta-deepen-coded-not-shippe.md](./hotel-pms/hotel-housekeeping-nafta-deepen-coded-not-shippe.md) (4.8 KB) |
| Front office chain | [front-office-chain.md](./hotel-pms/front-office-chain.md) (4.9 KB) |
| hotel_distribution (H-BL-30) | [hotel-distribution-h-bl-30.md](./hotel-pms/hotel-distribution-h-bl-30.md) (4.9 KB) |
| hotel_agency_portal (HOT-AGP) | [hotel-agency-portal-hot-agp.md](./hotel-pms/hotel-agency-portal-hot-agp.md) (0.7 KB) |
| hotel_banquets (H-BL-31) | [hotel-banquets-h-bl-31.md](./hotel-pms/hotel-banquets-h-bl-31.md) (0.9 KB) |
| MDM guest identity (W4) | [mdm-guest-identity-w4.md](./hotel-pms/mdm-guest-identity-w4.md) (4.6 KB) |
| CP workforce staff provision (Plan C) | [cp-workforce-staff-provision-plan-c.md](./hotel-pms/cp-workforce-staff-provision-plan-c.md) (3.5 KB) |
| Settlement hub (unified Front Cash) | [settlement-hub-unified-front-cash.md](./hotel-pms/settlement-hub-unified-front-cash.md) (4.3 KB) |
| hotel_transfers / hotel_banquets (MVP) | [hotel-transfers-hotel-banquets-mvp.md](./hotel-pms/hotel-transfers-hotel-banquets-mvp.md) (2.0 KB) |
| FO money / City Ledger (P5 — shipped 2026-08-03) | [fo-money-city-ledger-p5-shipped-2026-08-03.md](./hotel-pms/fo-money-city-ledger-p5-shipped-2026-08-03.md) (3.8 KB) |
| Pricing components / BAR accounting base (2026-08) | [pricing-components-bar-accounting-base-2026-08.md](./hotel-pms/pricing-components-bar-accounting-base-2026-08.md) (3.0 KB) |
| Management reports (HOT-RPT — W1 API) | [management-reports-hot-rpt-w1-api.md](./hotel-pms/management-reports-hot-rpt-w1-api.md) (2.8 KB) |
| Settings / RBAC (HOT-RBAC-01) | [settings-rbac-hot-rbac-01.md](./hotel-pms/settings-rbac-hot-rbac-01.md) (3.2 KB) |
| Master data / concierge catalog (2026-10) | [master-data-concierge-catalog-2026-10.md](./hotel-pms/master-data-concierge-catalog-2026-10.md) (1.1 KB) |
| T-48 guest modules (org switches, not priced SKUs) | [t-48-guest-modules-org-switches-not-priced-skus.md](./hotel-pms/t-48-guest-modules-org-switches-not-priced-skus.md) (1.1 KB) |
| T-49 buildings, room content, website builder | [t-49-buildings-room-content-website-builder.md](./hotel-pms/t-49-buildings-room-content-website-builder.md) (1.6 KB) |
| T-51 open API and webhooks | [t-51-open-api-and-webhooks.md](./hotel-pms/t-51-open-api-and-webhooks.md) (1.5 KB) |
| T-52 guest payment adapter | [t-52-guest-payment-adapter.md](./hotel-pms/t-52-guest-payment-adapter.md) (1.0 KB) |
| Related docs | [related-docs.md](./hotel-pms/related-docs.md) (0.6 KB) |
| Platform billing status | [platform-billing-status.md](./hotel-pms/platform-billing-status.md) (0.4 KB) |
