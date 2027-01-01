## Pricing components / BAR accounting base (2026-08)

| Route | API | Role |
|-------|-----|------|
| `/settings/policies#pricing` | `GET/PATCH /api/admin/pricing-policy` | Feature flags: occupancy / load yield / child absolute. `/settings/pricing-policy` redirects here |
| `/settings/pricing-components` | `GET /api/admin/pricing-components`, `POST …/[code]/versions` | Versioned service fee, meals, COGS (+ history/audit) |
| `/settings/seasons` | `GET /api/admin/price-seasons`, `PATCH …/[id]` | High/low season dates. Saving rewrites `effectiveFrom`/`effectiveTo` on sell cells of that season |
| `/settings/package-prices` | `GET/POST /api/admin/rate-plans/[id]/sell-versions` | Package sell grid by season, room type, meal, adults |
| `/settings/sanatorium-packages` | `GET/PATCH /api/admin/sanatorium-packages`, `POST …/sync`; FO `GET /api/fo/sellable-packages` | Hotel `HotelSellablePackage` catalog (gate `hotel_medical_sanatorium`); sync min/max from clinic |
| `/settings/daily-prices` | same sell-versions API | Daily grid for `WALKIN` (opens on that plan; `DAILY RATES` stays in the filter). Guest MEDICAL column from hotel catalog (≥2 active); Infotur = stay tariff |
| `/distribution/travel-agencies` | travel-agencies API | Agency name / `medicalPackageCode` are **not** package SoR (retired). `/settings/agency-medical-sku` redirects here |
| `/settings/bar-calendar` | BAR rates API | Accounting BAR grid + recommended extra-adult from components |
| `/settings/rate-restrictions` | `GET /api/master/rate-restrictions`, `POST …/cell`, `POST …/bulk` | Room type × rate plan × date price and restrictions (`minStayArrival`, `minStayThrough`, `maxStay`, CTA, CTD, stop sell). Cell and bulk edits enqueue Channex ARI. Booking create/change rejects a violating stay unless a rates admin sends `restrictionOverride` |
| `/settings/child-matrix` | `GET/POST /api/admin/child-matrix`, `PATCH/DELETE …/[id]` | Child age bands (% / absolute / freeCount); legacy `/distribution/child-matrix` redirects |
| `/settings/yield-rules` | yield-rules API | Load-based % (applied only if policy flag ON); legacy `/distribution/yield-rules` redirects |
| `/executive/unit-economics` | `GET /api/executive/unit-economics` | HOT-UE-01 Phase A proxy CPOR + floor risk |
| `/fo/status` | `GET /api/fo/status-dashboard` | Əsas menu, second item. Default `date` = open business day (not wall Baku). Elektra hotel dashboard: in-house / arrivals / departures / end of day, HK and occupancy, 9-day forecast, month-to-date sales. **Realized** arrivals/departures use `Stay.checkInBusinessDate` / `checkOutBusinessDate` (same as list chips); list table arrival/departure cells prefer those stamps when present; **expected** still planned CI/CO. ADR hotel-fo-business-day-checkin-out |
| `/fo/reservation-times` | `GET /api/reports/reservation-times` | Day filter = CI/CO business stamps; time columns = wall `actual*`. Defaults from `/api/business-date` |

ADR: `docs/adr/hotel/cashier/hotel-bar-accounting-vs-package-sell.md`, `docs/adr/hotel/common/hotel-occupancy-and-load-pricing-flags.md` · Nafta: `doc/nafta/BAR_DERIVED_2026.md`
