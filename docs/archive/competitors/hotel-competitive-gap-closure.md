> **Reference only.** Competitor / benchmark / gap analysis — not operational ADR canon. Live rules stay under `docs/adr/`. Do not treat this folder as implementation SSOT.

# ADR (DRAFT): Hotel PMS — compliance first, guest journey, open platform, revenue guidance

**Status:** Proposed (draft for review; not accepted until the owner says so)
**Analysis lenses (reconstructed, pending owner confirmation):** A operator / B architect-integrator / C owner-market. The original "three experts" definition could not be recovered; these lenses were reconstructed for the T21 cycle and may be renamed or redefined. Competitor claims come from vendor pages; "absent in code" claims are grep-based and must be re-verified by the implementing agent. "C<n>" identifiers refer to the T21 core-invariants checklist derived from the accepted core ADRs.
**Proposed path:** `docs/archive/competitors/hotel-competitive-gap-closure.md`
**Date:** 2026-12-06
**Scope:** `era-hotel-pms` (+ explicit contract asks to `packages/era-contracts` and `era-orchestrator`)
**Evidence:** the T21 analysis (kept outside the repo, with the cloud briefs) (competitors: Mews, OPERA Cloud, Cloudbeds, Apaleo, Elektraweb, Exely/Bnovo/TravelLine, Б-Офис ХИТ)
**Related:** `hotel-channel-manager-pack.md`, `hotel-ota-adapter-strategy.md`, `hotel-tourism-registry-gateway.md`, `guest-stay-app.md`, `hotel-guest-pii-ops-cache.md`, `hotel-dynamic-rate-plans.md`, `clinic-hotel-capacity-foresight.md`, `hotel-vouchers-promotions-certificates.md`, `era-mutation-audit-standard.md`

## Context

The hotel satellite is functionally broad (front office, folio, City Ledger, night audit, HK, B2B contracts, dynamic rates, banquets) but still `mvp`/`pilot_ready: false`. Competitor review shows six gaps that block selling it beyond the pilot property: (1) guest registration with the State Tourism Agency programme is manual, (2) live OTA is a stub, (3) no guest self-service (online check-in), (4) no guest payment layer, (5) no open partner API/webhooks, (6) no booking-pace guidance. It also shows structural strengths no competitor has (sanatorium capacity, one cash desk, MDM person, local compliance in one product) that the plan must protect.

## Decision

**D1 — Compliance is the first wave.** Guest electronic registration (Cabinet of Ministers Resolution No 86, 2023-03-17; State Tourism Agency "Guest Registration Programme" on the Tourism Registry) and DMS registration of foreigners staying >15 days become a tracked workflow on `MigrationRegistration`: responsible person, submission status, retry, check-out sync, exports. Adapter stays behind `TOURISM_REGISTRY_*` runtime config with mock default; live is reported STUB until the owner confirms the agency channel and legal review (the DMS deadline appears as 15 days on one official page and 10 days on another). **Status (2026-12-11, PR #79):** `/migration` has a GMS email-OTP dialog. The code is hashed and the portal token is sealed. The mailbox transport is still a silent port. HOT-GMS-01 is API/SCREEN. AC-HOT-GMS stays 🟡. The live agency channel stays STUB.

**D2 — Live OTA goes through the Channex hub only.** Keep `hotel-channel-manager-pack.md` as the contract: org-scoped `ChannelManagerBinding`, no operational env credentials, ARI push of ≥ 1 year, idempotent reservation ingest, sync-error journal and health. No direct Booking.com/Expedia connectivity (Booking.com is not onboarding new connectivity providers; Expedia CPP requires ETP/VAP/virtual-card booking support and PCI). **Status (2026-12-11, PR #76 and #78):** stay, BAR, auto-BAR, and sell-version writes enqueue a non-blocking Channex push. The Nest process drains `ChannelAriJob` (overlap guard, exponential backoff, `FAILED` after 5 attempts, sync journal and channel health), beside `POST /api/cron/channel-ari-drain`. The restriction payload carries `min_stay_arrival`, `min_stay_through`, `max_stay`, closed to arrival, closed to departure, and `stop_sell`. Desk push stays 14 days; `fullSync: true` covers 365 days. Direct Booking.com / Expedia stays out. HOT-CH-02 stays **STUB** until Super-Admin `pmsCertified`. AC-HOT-CM stays 🟡. Not Scaffold ✅.

**D3 — Guest self-service is a signed-link web flow before it is an app.** Online check-in/pre-arrival is a public, tokenised, rate-limited page (PWA-capable) that creates a `PreArrivalSubmission` in `PENDING`. Staff approve; only then `linkPersonIdentity` runs and the hotel guest cache is updated. Uploaded documents live in `@era/storage` with TTL and are never copied into hotel tables. The native guest app (`guest-stay-app.md`) later reuses the same API. **Status (2026-12-11, PR #79):** `HotelPolicy.onlineCheckInEnabled` defaults to false. Off returns 403 on staff routes and 404 on a public token. On, the reservation card opens `/online-checkin/[token]`. Document bytes are not stored. HOT-OCI-01 is API/SCREEN. AC-HOT-OCI stays 🟡. The native guest app is still later.

**D4 — Payments are an adapter interface, not a PCI scope.** The satellite never sees PAN. It requests payment links / card-on-file / pre-auth through an `AcquirerAdapter` interface (provider chosen per org). Mock provider ships; real providers are separate tasks gated by credentials. **Status (2026-12-11, T-52):** the orchestrator has no guest-stay `CardAuthorization` the hotel can reuse without taking card data. `HotelPaymentIntent` and `HotelPaymentProviderConfig` are hotel-local create-only rows. The legacy hotel `CardAuthorization` hold stays a separate desk path and is not this adapter. `era-hotel-pms` does not accept or store PAN or CVV. Provider default is `MOCK`. `KAPITAL`, `ABB`, and `PASHA` throw `ACQUIRER_NOT_CONFIGURED` without sealed credentials and `ACQUIRER_STUB` with credentials. A captured mock payment posts one idempotent `CARD` folio line and uses `@era/fiscal` only through the existing folio fiscal path (no synthetic receipt). HOT-PAY-01 is API/SCREEN. AC-HOT-PAY stays 🟡. Not Scaffold ✅.

**D5 — Property open API and signed webhooks live in the hotel.** **Status (2026-12-11, T-51):** `HotelApiKey`, `HotelWebhookEndpoint`, and `HotelWebhookDelivery` are tenant rows in `era-hotel-pms`. The raw key and the signing secret are shown once and stored only as a SHA-256 hash or a sealed box. Open routes are `/api/open/v1` (`Authorization: Bearer` or `X-API-Key`, required scope, rate limit). Outbound posts carry `X-ERA-Signature` (`sha256=<hmac>` of `timestamp.rawBody`), `X-ERA-Event`, `X-ERA-Delivery-Id`, and `X-ERA-Timestamp`. Delivery is `POST /api/cron/hotel-webhooks-drain` plus an in-process timer, with backoff and `DEAD` after 8 attempts. Events: `reservation.created`, `reservation.updated`, `reservation.cancelled`, `reservation.checked_in`, `reservation.checked_out`, `reservation.room_changed` (keycard ISSUE / RECODE / REVOKE), `room.status_changed`, `building.status_changed` (product OOD is inventory OOO), and `webhook.test`. `OTEL KİLİT v4.4.7:ME` and other partner systems consume this contract. The certified lock vendor adapter stays STUB. HOT-OPEN-01 is API/SCREEN. AC-HOT-OPEN stays 🟡. AC-HOT-INT stays 🟡. An orchestrator `platform_*` add-on is a later slice and is not this one. Not Scaffold ✅.

**D6 — Revenue guidance is advisory.** Add a `hotel_fact_*` daily mart (pace, pickup, ADR, occupancy forecast) and show **recommended BAR deltas** next to the existing yield/load rules. No autopilot; applying a recommendation is a normal audited rate edit (`HOT-OCC-01` flags stay authoritative). **Status (2026-12-11, PR #76 and #78):** the pace mart is not built. What landed is the Pricing & Restrictions Center. Auto-BAR prices from `cleanBase` (an existing AUTO amount is never the base) and skips locked MANUAL cells, so a second run does not compound. `/settings/rate-restrictions` edits the daily price and `minStayArrival`, `minStayThrough`, `maxStay`, CTA, CTD, and stop sell, including bulk edit by weekday. A cell or bulk save enqueues Channex ARI. Booking create and change reject a violating stay unless a rates admin sends `restrictionOverride`. HOT-RST-01 is API/SCREEN. AC-HOT-RST stays 🟡. HOT-OCC-01 stays SHIPPED (same actors, no new screen). Not Scaffold ✅. Not an autopilot.

**D7 — Task engine for HK/service.** One `Task` model (type, checklist, photo proof, SLA, assignee, linked room/work-order) behind HK board and service requests; the existing `HousekeepingTask` / `MaintenanceWorkOrder` migrate by adapter, not by rewrite. **Status (2026-12-11, T-53):** `HotelTaskChecklistTemplate` is the T1 checklist catalog. `HotelServiceTask` is the unified row (`HOUSEKEEPING` / `MAINTENANCE` / `GUEST_SERVICE` / `INSPECTION`) with checklist state, `@era/storage` photo keys (no bytes in the hotel DB), SLA, and assignee. `GET /api/service-tasks` and status/assignee writes sync linked `HousekeepingTask` / `MaintenanceWorkOrder` rows. Active legacy rows backfill idempotently. Required checklist items block `COMPLETED`. Layer B audits create, assign, status, checklist, and photo. Grants: `api:service_tasks.read` and `api:service_tasks.manage` (catalog v10 for roles that already manage housekeeping). The board is `/hk/service-tasks`. HOT-TASK-01 is API/SCREEN. AC-HOT-TASK stays 🟡. Not Scaffold ✅.

**D8 — Sanatorium capacity-aware selling is a contract, not an import.** The hotel asks "do procedure slots exist for this stay window?" through a read contract in `era-contracts` answered by the clinic side via events/gateway; the hotel never imports clinic code. Overselling policy is a per-org setting (warn / block). **Status (2026-12-11, PR #79):** `clinicCapacityAlarmEnabled` defaults to false (threshold default 85%). Off: the executive cockpit stays silent and sanatorium booking is not blocked by clinic load. On: the banner appears only when occupied load is at or above the threshold. HOT-CLINIC-ALARM-01 is API/SCREEN. AC-HOT-CLINIC-ALARM stays 🟡. The slot-existence read contract is still open.

**D9 — Elektraweb dual-run has an exit plan.** Dual-run bridge stays HEADLESS; add a reconciliation report (reservations, folio totals, night audit) with an explicit cut-over checklist so a migrating hotel can switch off Elektraweb. **Owner note (2026-12-11):** D9 stays deferred. Besides Elektraweb, the future migration and reconciliation bridge also includes **Exely**. («D9 пока отложен; помимо Elektraweb в объём будущего моста миграции/сверки добавляется Exely».)

## Alignment with the core ADR set (see the T21 core-invariants checklist (kept outside the repo))

| Decision | Invariants honoured | How |
|---|---|---|
| D1 | C5, C8, C9, C10, C20 | PII stays MDM-linked; every status change audited (Layer B); Baku business day for deadlines; STUB until live |
| D2 | C1, C3, C17, C19, C20 | credentials per org in CP binding, no env; Nest drain and restriction payload landed (PR #76, #78); direct OTA and uncertified live stay STUB |
| D3 | C5, C13, C14, C17 | no PII persisted outside MDM/storage; az/ru/en; kit UI; public endpoint is token-gated + rate-limited |
| D4 | C1, C6, C7 | No PAN in the hotel; provider credentials sealed per org; fiscal through the existing `@era/fiscal` folio path; capture posts one folio payment |
| D5 | C1, C2, C11, C21 | hotel-local keys and HMAC outbox (T-51); tenant isolation; orchestrator add-on later |
| D6 | C16, C9, C20 | pace mart not built; restrictions center enforces stay rules (PR #76, #78); no BAR autopilot |
| D7 | C8, C12, C15 | Layer B on task mutations (T-53); `api:service_tasks.read` / `api:service_tasks.manage`; checklist templates are the T1 catalog `HotelTaskChecklistTemplate` |
| D8 | C2, C4 | contract + events; per-org policy, not topology |
| D9 | C3, C20 | read-only reconciliation; no schema fork |

## Tensions (flagged, none silently bent)

| ID | Tension | Resolution proposed |
|---|---|---|
| T-1 | D3 collects identity data before MDM exists, against C5 "PII only in MDM" | store only in `@era/storage` with TTL (e.g. 30 days), encrypted, auto-purged; MDM link on approval; hotel tables hold `globalPersonId` + masked cache (`hotel-guest-pii-ops-cache.md`) |
| T-2 | D5 was planned as an orchestrator add-on, outside the hotel agent card | T-51 is the hotel-local slice (keys, scopes, signed outbox). The orchestrator `platform_*` add-on remains a later shared PR |
| T-3 | D1 live submission needs a state channel that may require ASAN/Vahid Giriş-identified responsible person | model the responsible person as a staff attribute; no credential storage in hotel; confirm channel with owner/legal |
| T-4 | `industry-satellite-api-nest-migration.md` is still "Implementing" while the owner's task #1 rewrites hotel controllers | all new endpoints are native Nest controllers; items touching the same files rebase on task #1 |

## Consequences

- Positive: removes the regulatory blocker, makes OTA live path concrete, adds the three features reviewers expect from a 2026 PMS (self check-in, payments, API), keeps unique sanatorium advantage.
- Negative: several items depend on external credentials/certification and stay STUB; the D5 orchestrator add-on and the D8 slot contract are still later; more T1 catalogs to administer.

## Non-goals

Opera-class folio windows/styles; chain CRS/multi-property; becoming a payment processor; a general report builder or deep BI on SHARED (`extensibility-forms-print-reports.md` §2); native mobile app in this ADR.

## T-48 implementation note (Chingiz refinements)

These three items are implemented in `era-hotel-pms` without a new priced SKU, so hotel bundle prices stay unchanged.

- **D1.** Migration PRO queue (`/migration`) has a GMS email-OTP dialog. The one-time code is hashed, the portal token is sealed, and neither value is returned to the client or written to the audit payload. Status phases are waiting / sent / registered / error, with history and resend. The mailbox transport is a silent port until a live GMS channel is confirmed (ADR D1 live path stays STUB).
- **D3.** Online check-in is an org switch `HotelPolicy.onlineCheckInEnabled` (default **false**), edited at `/settings/guest-modules`. Off: the front-office menu item is hidden and staff routes return 403; a public token returns 404. On: a signed link from the reservation card opens `/online-checkin/[token]`. The submission stores document metadata only (no file bytes) and copies citizenship, birth date and document number onto the guest profile.
- **D8.** `clinicCapacityAlarmEnabled` defaults to **false** (threshold default 85%). While off, the executive cockpit does not show the clinic banner and sanatorium booking is not blocked by clinic load. While on, the banner appears only when occupied load is at or above the threshold.

## T-50 status and Chingiz decisions (2026-12-11)

PR #76 and #78 close the ARI and restrictions slice of D2 and D6. PR #79 is the current D1 / D3 / D8 slice (section above and the T-48 note). PR #80 is the buildings, room content, and website-builder slice. None of these rows are Scaffold ✅, SHOW, or Pilot. `docs/editions/hotel.yaml` stays `mvp` / `pilot_ready: false`.

Chingiz, 11 December 2026, recorded here so the chain does not drop them:

- **Buildings.** A hotel has buildings with service status ACTIVE / OOS / OOO. Product OOD is room inventory OOO. A status change cascades doors in one transaction. Occupied stays keep cleanliness. Vacant closed doors reduce channel availability and schedule Channex ARI. HOT-BLD-01 is API/SCREEN. AC-HOT-BLD stays 🟡 (PR #80).
- **Room content.** Amenities and photos live on the room and the room type in master data. Same HOT-BLD-01 row. Not a separate priced SKU (PR #80).
- **Website builder.** A separate org switch, default off, edited at `/settings/guest-modules`. The public site `/site/[slug]` is 404 until the module and the published flag are both on. This is not the control-plane marketing site. HOT-SITE-01 is API/SCREEN. AC-HOT-SITE stays 🟡 (PR #80).
- **Door locks.** `OTEL KİLİT v4.4.7:ME` consumes the T-51 hotel open API and the stay/room webhook catalogue (issue on check-in, recode on a room change, revoke on check-out or cancel). There is no certified vendor driver. AC-HOT-INT stays 🟡. Locks stay STUB until field UAT.

## T-51 open API and webhooks (2026-12-11)

Staff manage keys, subscriptions, and the delivery journal at `/settings/open-api` (`SCREEN_SETTINGS`). A partner calls `/api/open/v1` with a hotel key. A staff cookie does not open those routes. Production webhook URLs reject loopback and link-local hosts. Guest payloads on reservation events carry the name, the room number, and the dates, not documents or phone numbers. Keycard acknowledgements are `POST /api/open/v1/keycards/ack` (`keycards:write`) and are idempotent on `clientEventId`. The machine-readable contract is `GET /api/open/v1/openapi.json`. HOT-OPEN-01 is API/SCREEN. AC-HOT-OPEN stays 🟡 and out of the Scaffold BE rollup. AC-HOT-INT stays 🟡. `docs/editions/hotel.yaml` stays `mvp` / `pilot_ready: false`.
- **Live Omnitech.** A live call with no endpoint throws and does not return a synthetic receipt (PR #76, `docs/adr/era-fiscal-kkm-kit.md`). The LAN-bridge `.exe` and a certified live till are queued after the Baku pilot. The vendor row stays STUB. Not Scaffold ✅.

## T-52 guest payment adapter (2026-12-11)

Staff choose the acquirer at `/settings/payments` (`SCREEN_SETTINGS`). The folio tab creates a payment link, a pre-authorization, or a card-on-file reference, then Capture / Void / Refund under `FOLIO_PAYMENT`. The mock checkout is `/pay/mock/[intentId]` and `POST /api/public/payments/mock/:intentId`. It runs only while the org provider is `MOCK`. The signed callback is `POST /api/public/payments/webhook` (`X-ERA-Payment-Signature` over the canonical JSON body). Live bank adapters do not return a fake approval. HOT-PAY-01 is API/SCREEN. AC-HOT-PAY stays 🟡 until a certified acquirer and field UAT. `docs/editions/hotel.yaml` stays `mvp` / `pilot_ready: false`.

## Open questions for the owner

1. Which Channex plan/credentials will be used for the pilot property? 2. Who is the registered "responsible person" and is ASAN/Vahid Giriş automation allowed? 3. Which local acquirer (bank e-commerce API) should be the first real `AcquirerAdapter`? 4. Is the Elektraweb dual-run cut-over date known?
