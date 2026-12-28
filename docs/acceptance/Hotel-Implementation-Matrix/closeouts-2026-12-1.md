**Closeout (2026-12-28 stay-slice coalesce / plan overdue):** No new Scaffold ✅. AC-HOT-AMEND stays 🟡 (UAT §35 open) and is not reopened. `alignStaySlices` stretches the header arrival onto the same door/tariff in one pass (CHECK_IN_EARLY) and coalesces touch segments after hole fill; room-plan overdue uses reservation checkout on segment bars; ops `coalesce-adjacent-stay-slices.ts`. Negatives: `__tests__/stay-slice-align.spec.ts`, `__tests__/room-plan-spans.spec.ts`, `__tests__/plan-bar-theme.spec.ts`. HOT-FO-04 stays API. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-16 e-reg queue poll):** No new Scaffold ✅. AC-HOT-EREG stays 🟡 and **out of Scaffold BE rollup**. There is no PRD AC sentence and no field UAT on the live portal. Negatives: `__tests__/ereg-queue-poll.spec.ts` (tabs, AZE excluded, in-house only, missing scan, 15 calendar days, working days with a holiday, Bildiriş history, poll does not run outside the window or without a session and does not sign in). OpsUI `/migration`. SatAdmin `/settings/migration`. OrgOwner and SuperAdmin —. Gate/Pilot/`hotel.yaml` sell claim unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-13 e-regv2):** No new Scaffold ✅. AC-HOT-EREG stays 🟡 and **out of Scaffold BE rollup**. There is no PRD AC sentence and no field UAT. Negatives: `__tests__/ereg-funnel.spec.ts` (SKU off does not enqueue; AZ is not foreign; check-out of TO_SEND stays TO_SEND), `__tests__/gms-service-hours.spec.ts` (Saturday 13:00 and Sunday are outside the saved window; a hotel Sunday window is honored; a timeout outside the window is informational and the queue array is kept), `__tests__/ereg-v2-client.spec.ts` (portal field error; empty manual code). OpsUI `/migration`. SatAdmin `/settings/migration`. OrgOwner and SuperAdmin —. Does not reopen AC-HOT-GMS 🟡 or AC-HOT-FO ✅. Gate/Pilot unchanged. `hotel.yaml` sell claim unchanged. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 night-audit zero price wording):** No new Scaffold ✅. HOT-NA-01 stays SHIPPED and is not reopened. `stopIfZeroNightPrice` defaults on: the preview stops, the screen shows «Gecə qiyməti — N» and the room numbers, and Günü bağla stays disabled. COMP and HOUSE are skipped. Policy off: the run names the stay and continues. Docs only. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 card stay action business day):** No new Scaffold ✅. AC-HOT-FO stays ✅ and is not reopened. The reservation-card plane and footer choose early check-out while the open business day is before planned checkout, and confirm check-out on or after that day. The Asia/Baku calendar is used only when the business day is missing. `checkoutReservation` shortens the stay on the same day. Unused-nights refund stays on the wall calendar (HOT-CO-04 D1) and is not switched. Negatives: `__tests__/stay-window-plane.spec.ts`, `__tests__/checkout-business-day-window.spec.ts`. HOT-CO-01 and HOT-CO-04 stay SHIPPED. OpsUI only. SatAdmin / OrgOwner / SuperAdmin unchanged. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 room plan departures):** No new Scaffold ✅. No new PRD AC sentence. The room plan opens on yesterday (Asia/Baku). Checkout on the first visible day is a departure half-bar. IN_HOUSE with checkout already in the past is returned and painted through today; the door is occupied through today. CHECKED_OUT before the window stays hidden. Dates are not written. Negatives: `__tests__/room-plan-shapes.spec.ts`, `__tests__/room-plan-service.spec.ts`, `__tests__/room-plan-window.spec.ts`, `__tests__/plan-bar-theme.spec.ts`. OpsUI only. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-13 group booking operations):** No new Scaffold ✅. HOT-BOOK-01 stays SHIPPED deepen. AC-HOT-FO stays ✅ and is not reopened. Cancel group and `cancelReservation` accept only `OPTION` and `CONFIRMED`; `IN_HOUSE` and closed stays return `CANCEL_NOT_PRE_ARRIVAL`. The default date selection still includes `IN_HOUSE`; cancel leaves those rooms unchecked and disabled. Group save sends the changed header fields, so a name edit does not clear company, booker, or agency. An agency or company change keeps the stay-card payer rules (`AGENCY_REQUIRED_FOR_PAYER`, `COMPANY_REQUIRED_FOR_PAYER`, `CONTRACT_REQUIRED_FOR_PAYER`, `COMMERCIAL_AMEND_REQUIRED`). A checkout-only date change does not rewrite each room's check-in. Creating a multi-room group deletes the envelope if a later room fails. Adding a room copies payer, commission basis, and booker fields. Negatives: `__tests__/group-reservation-ops.spec.ts`, `__tests__/group-booking-patch.spec.ts`, `__tests__/group-booking-create.spec.ts`, `__tests__/cancel-pre-arrival.spec.ts`. OpsUI only. SatAdmin / OrgOwner / SuperAdmin unchanged. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-13 reservation card save):** No new Scaffold ✅. AC-HOT-AMEND and AC-HOT-RST stay 🟡 and are not reopened. `PATCH /api/reservations/:id/full` strips `transferDecisions`, runs transfer, medical-package, and package-sell checks before the first write, and commits the reservation, guest upsert-by-id, nightly rates, and stay slices in one transaction. Stop-sell, CTA, and min stay run only when the hotel date, room type, or rate plan changed; a longer stay checks the added nights. Incomplete names block a door assign or move. The card uses `+04:00`, re-sends the full form for a commercial amend, saves a dirty card before check-in, keeps the room-move choice on a transfer retry, and POSTs the open party to guest-overlaps. Negatives: `__tests__/reservation-card-stabilize.spec.ts`, `__tests__/card-save-flow.spec.ts`, `__tests__/rate-restrictions.spec.ts`. HOT-FO-04 and HOT-RST-01 stay API. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-13 in-house Dirty door save):** No new Scaffold ✅. AC-HOT-AMEND stays 🟡 (UAT §35 open) and is not reopened. `PATCH /api/reservations/:id/full` skips the cleanliness check when the guest is already `IN_HOUSE` in that exact door. Share overlap, capacity, and guest names stay. An immediate move onto a vacant door that is not Clean or Inspected is refused and names the target. A future date, or a door another in-house guest still occupies, still waits. The vacated door becomes Dirty. A stay that has not arrived may still hold a dirty in-service door. Check-in into Dirty stays refused. Negative: `__tests__/inhouse-dirty-door-save.spec.ts`. HOT-FO-04 stays API. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-13 cross-class room move confirm):** No new Scaffold ✅. AC-HOT-AMEND stays 🟡 (UAT §35 open) and is not reopened. Changing the charged or given category clears only the room picker. Save compares the pending door to the room loaded from the server. Confirm sends `settlement` once (`moveReasonCode` when in-house). A second `ROOM_TYPE_SETTLEMENT_REQUIRED` on that request is a toast. The server still refuses a cross-class door with no settlement (`doorTypeNeedsSettlement` ignores the given type). Negatives: `__tests__/card-room-move-patch.spec.ts`, `__tests__/card-room-move-cross-class.spec.ts` (`403` STWN → `411` JSUIT, `HOTEL`, CONFIRMED and IN_HOUSE). HOT-FO-04 stays API. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-13 removed companion check-in):** No new Scaffold ✅. There is no new PRD AC sentence, so this is not a new scaffold claim. AC-HOT-FO stays ✅ and is not reopened. Check-in identity gaps are the live `ReservationGuest` rows. Saving the party moves `Reservation.guestId` onto the remaining primary when that link is no longer in the party. A header guest who is already off the party does not block check-in while another named guest remains. An empty party still checks the header guest. Negative: `__tests__/guest-stay-requirements.spec.ts` (removed companion passes; the remaining guest still blocks; an empty party still checks the header). OpsUI only. SatAdmin / OrgOwner / SuperAdmin unchanged. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-12 MRZ preview zoom):** No new Scaffold ✅. The passport scanner fits a large scan and zooms to 500% (buttons and wheel). The MRZ box stays in image layout pixels and the OCR canvas is cut from `naturalWidth`/`naturalHeight`, then clamped toward 1600–2400px. Negative: `__tests__/mrz-preview-geometry.spec.ts`. AC-HOT-MRZ stays 🟡 (UAT-SMOKE §2 3a open) and is not reopened. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-12 UI pixel diffs):** No new Scaffold ✅. `npm run test:ui:pixel` compares Linux screenshots of transfers, guest create, passport scanner, room booking, rooms, folio, and room type. There is no PRD AC sentence, so it stays off Scaffold ✅. AC rows are not reopened. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-13 group list and group tab):** No new Scaffold ✅. HOT-UI-01 and HOT-BOOK-01 stay SHIPPED deepen. AC-HOT-FO stays ✅ and is not reopened. `/fo/groups` is one row per group. The saved card opens on Group (all N) for shared fields, bulk dates, and bulk cancel of the checked rooms. A room chip stays that room's card. Negatives: `__tests__/group-reservation-list.spec.ts`, `__tests__/group-date-plan.spec.ts`, `__tests__/group-reservation-ops.spec.ts`. Geometry: `e2e/ui-geometry/specs/hotel.spec.ts`. OpsUI only. SatAdmin / OrgOwner / SuperAdmin unchanged. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-12 group booker quick-create):** No new Scaffold ✅. HOT-BOOK-01 stays SHIPPED deepen. AC-HOT-FO stays ✅ and is not reopened. There is no new PRD AC sentence, so the existing ✅ is not a new scaffold claim. The booker / contact guest on group create and allotment pickup can add a Guest inline (`POST /api/guests`). Negatives: `__tests__/booker-guest-quick-create.spec.ts` (missing name, bad email, duplicate email/phone/name selects the existing card, API error, in-flight lock). Geometry: `e2e/ui-geometry/specs/hotel.spec.ts`. OpsUI only. SatAdmin / OrgOwner / SuperAdmin unchanged. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A (no DELIVERY % or consumer-hook change).


**Closeout (2026-12-12 UI geometry smoke):** No new Scaffold ✅. The smoke has negatives (`e2e/ui-geometry/specs/self.spec.ts`: giant SVG, stretched checkbox, clipped list, duplicate label, pageerror) but no PRD AC sentence, so it stays off Scaffold ✅. AC-HOT-XFER and AC-HOT-FO stay ✅ and are not reopened. AC-HOT-MRZ stays 🟡 (field UAT open) and is not reopened. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-13 MRZ guest card):** No new Scaffold ✅. AC-HOT-MRZ stays 🟡 and **out of Scaffold BE rollup** (UAT-SMOKE §2 3a open). AC-HOT-GST-PHONE stays 🟡 (UAT open) and is not reopened. Negatives: `__tests__/mrz-parse.spec.ts` (AZ TD1 `0YXFST6` / `AB2216647` / `ID_CARD`; `D<<`; mononym; trailing `KK`; OCR digits; century pivot; TD1 overflow), `__tests__/mrz-match-guest.spec.ts` (FIN only after check digits; ID card by number and MRZ name, not as FIN), `__tests__/mrz-scan-payload.spec.ts` (fill-not-clear; serial not copied to passport/FIN), `__tests__/guest-document-upsert.spec.ts`, `__tests__/guest-card-clear.spec.ts` (patronymic, gender before MDM, phone contacts), `__tests__/guest-fin-document.spec.ts`. HOT-MRZ-01 stays API. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-12 MRZ AZ FIN):** No new Scaffold ✅. AC-HOT-MRZ stays 🟡 and **out of Scaffold BE rollup** (UAT-SMOKE §2 3a open). Negatives: `__tests__/mrz-parse.spec.ts` (AZ TD1 `0YXFST6` / `AB2216647` / `ID_CARD`; filler OCR; glued 90/88/72; TD2; KZ/UZ/TR/GE), `__tests__/mrz-match-guest.spec.ts` (FIN before MRZ name and passport), `__tests__/guest-identity.spec.ts` and `__tests__/guest-fin-document.spec.ts` (`nationalIdFin` → `GuestDocument` `FIN`, ID card serial kept). HOT-MRZ-01 stays API. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-12 transfer stay picker):** No new Scaffold ✅. AC-HOT-XFER stays ✅ and is not reopened. `GET /api/reservations?transferPicker=1` returns every `IN_HOUSE` stay (no `take`) before `CONFIRMED`/`OPTION`. `guestId` on reservations and transfers matches `ReservationGuest`. The form has one stay search and compact passenger rows. Negatives: `__tests__/transfer-stay-picker.spec.ts` (check-in-desc window misses the early in-house stay; party `guestId`; one picker; no checkbox stretched by `FORM_INPUT_CLASS`). Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-11 T-53 unified task engine):** No new Scaffold ✅. AC-HOT-TASK is 🟡 and stays **out of Scaffold BE rollup**. Unit negatives exist (`__tests__/hotel-service-tasks.spec.ts`: required checklist blocks `COMPLETED`, storage key vs data URL, idempotent housekeeping backfill, work-order status write-back). No PRD AC sentence and no field UAT. AC-HOT-HK stays ✅ and is not reopened. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-11 T-52 guest payment adapter):** No new Scaffold ✅. AC-HOT-PAY is 🟡 and stays **out of Scaffold BE rollup**. Unit negatives exist (`__tests__/guest-payment-adapter.spec.ts`: card number refused, live acquirer without credentials throws, live acquirer with credentials stays STUB, bad webhook signature rejected, void after capture refused). No PRD AC sentence and no field UAT. Live banks stay STUB. Does not reopen AC-HOT-CASH ✅. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-11 T-51 open API and webhooks):** No new Scaffold ✅. AC-HOT-OPEN is 🟡 and stays **out of Scaffold BE rollup**. Unit negatives exist (`__tests__/open-api-webhooks.spec.ts`: unknown scope, revoked key, production loopback URL, redirect is not followed, duplicate event id, `DEAD` after 8 attempts). No PRD AC sentence and no field UAT. AC-HOT-INT stays 🟡. Locks stay STUB. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-11 T-50 rate matrix and Channex ARI drain):** No new Scaffold ✅. AC-HOT-RST is 🟡 and stays **out of Scaffold BE rollup**. Unit negatives exist (`__tests__/rate-restrictions.spec.ts` stop-sell, CTA, CTD, min stay, max stay, and admin override skips the rate query; `__tests__/auto-bar-engine.spec.ts` does not use an AUTO cell as the base; `__tests__/channel-ari-drain.spec.ts` marks FAILED after the attempt ceiling and posts restriction fields). No PRD AC sentence and no field UAT. AC-HOT-CM stays 🟡 and is not reopened. AC-HOT-RATE stays ✅ and is not reopened. HOT-OCC-01 and HOT-CH-01 stay SHIPPED. HOT-CH-02 stays STUB. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-11 T-49 buildings, room content, website):** No new Scaffold ✅. AC-HOT-BLD and AC-HOT-SITE are 🟡 and stay **out of Scaffold BE rollup**. Unit negatives exist (`__tests__/building-status-core.spec.ts` cascade to OOS/OOO and restore to ACTIVE; `__tests__/hotel-buildings-site.spec.ts` closed-door cap and public 404 when the module is off). No PRD AC sentence and no field UAT. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-11 T-48 GMS OTP, online check-in, clinic alarm):** No new Scaffold ✅. AC-HOT-GMS, AC-HOT-OCI, and AC-HOT-CLINIC-ALARM are 🟡 and stay **out of Scaffold BE rollup**. Unit negatives exist (`__tests__/gms-otp-flow.spec.ts` bad code and expired session; `__tests__/online-checkin-module.spec.ts` staff 403 and public 404 when the switch is off; `__tests__/clinic-capacity-alarm.spec.ts` default off and no booking block). There is no PRD AC sentence and no field UAT. The live GMS mailbox stays a silent port. Does not reopen AC-HOT-FO ✅ or AC-HOT-CASH ✅. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 card and loyalty token at call time):** No new Scaffold ✅. AC-HOT-CASH stays ✅ and is not reopened. Card hold and loyalty burn read `CONTROL_PLANE_SERVICE_TOKEN` inside the function that sends the request. HOT-CASH-01 stays SHIPPED. OpsUI / SatAdmin / OrgOwner / SuperAdmin unchanged. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 Nest phase C batch 13 remaining desks):** No new Scaffold ✅. Staff desks (service, stock, MDM person, migration, fleet, tourism, transfers, concierge, fiscal, dispatch, infotour promo, and the other named desks) are native Nest on `HotelStaffGuard`. `POST /api/service/guest-request` stays public. `PUT /api/service/recurring` stays cron-secret. Guest-app token routes stay bearer checks. Import still passes `hotelNestSession` into `assertHotelImportAccess`. HOT-GUEST-APP-01 through HOT-GUEST-APP-10 and HOT-INFOTOUR-01 stay API. AC-HOT-GUEST-APP and AC-HOT-INFOTOUR stay 🟡 and out of the BE rollup. HOT-05, HOT-MDM-01, HOT-MDM-02, HOT-XFER-01, HOT-TOUR-01, and IND-VOEN-01 stay SHIPPED. AC-HOT-FO and AC-HOT-CASH stay ✅ and are not reopened. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 double in-house guest + door overlap on card save):** No new Scaffold ✅. AC-HOT-FO stays ✅ and is not reopened. Check-in (including early, group members, import, Elektraweb in-house, undo-checkout, and adding a live companion) returns 409 `GUEST_ALREADY_IN_HOUSE` when that person is already in house on overlapping dates. A card save that changes dates or the door runs the room clash check even when the client sends `shareEligible: false`. Silent auto-share of two plain singles is removed. Negatives: `__tests__/guest-double-inhouse.spec.ts`, `__tests__/door-date-extend.spec.ts`, `__tests__/shared-twin-negative.spec.ts`. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 page column):** No new Scaffold ✅. The shared page inset has no PRD AC sentence and no negative path, so it stays off Scaffold ✅. Title and body share the header inset (`px-3` / `sm:px-6`). The room plan stays full width of that column. AC-HOT-FO stays ✅ and is not reopened. Actor columns in COVERAGE stay as they are. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 Nest phase C batch 12 banquets, FO, groups, rooms):** No new Scaffold ✅. Banquet, front-office, group, executive, room, room-plan, room-service, and stay-mobility routes are native Nest on `HotelStaffGuard`. Banquet and group creates stay 201. HOT-BEO-01 and HOT-FO-02 stay SHIPPED. HOT-FO-03 through HOT-FO-07 stay API. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-14 clinic consumable business day):** `GET /api/internal/v1/business-date` returns the open hotel day for department-clinic consumables. Unknown SKU on the day document still rejects the document. No new Scaffold ✅. HOT-NA-01 stays SHIPPED. Gate/Pilot/`hotel.yaml` untouched.


**Closeout (2026-12-10 Nest phase C batch 11 auth, public, cron, night audit):** No new Scaffold ✅. Night audit stays on `HotelStaffGuard`. Login, logout, and SSO stay public. Cron stays `cron-secret` and a rejected secret is still plain text 401. Cron windows are unchanged. IBE CORS headers stay on the response. Qaime day-close stays 409 or 503. HOT-NA-01/02/03/04 stay SHIPPED. HOT-NA-05 stays API. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 Nest phase C batch 10 tours, POS, PMS, procedures):** No new Scaffold ✅. AC-HOT-CASH stays ✅ and is not reopened. Tour pay still sends the audit header and opens the cashier shift from the session. `/api/pos/room-charge` and `/api/pms/*` stay pos-bridge (`assertPosBridgeOrPermission`). HOT-TOUR-01 and HOT-CASH-01 stay SHIPPED. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 Nest phase C batch 9 integrations, internal):** No new Scaffold ✅. AC-HOT-INT stays 🟡 and out of the BE rollup. Staff integration desks use `HotelStaffGuard`. `/api/internal/v1` stays on the service token or bridge secret. A staff cookie does not open it. HOT-06 stays HEADLESS. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 Nest phase C batch 8 distribution, agency, companies):** No new Scaffold ✅. AC-HOT-AGP stays 🟡 and out of the BE rollup. `/api/agency/*` stays agency-token auth. A staff cookie still does not open it. Commission pay and agency/company settlement stay Finance-only. HOT-AGP-01 stays API. HOT-AG-COMM-01, HOT-CH-01, HOT-CL-03, and HOT-CL-06 stay SHIPPED. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 Nest phase C batch 7 folios, cash, settlement):** No new Scaffold ✅. AC-HOT-CASH stays ✅ and is not reopened. Folio charge, payment, settle, and close are native Nest. Amounts, rounding, bank reference, terminal id, audit header, and cashier label are unchanged. `POST /api/settlement/pending` stays `pos-bridge`. HOT-CASH-01/02/06 and HOT-CO-03/05 stay SHIPPED. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 Nest phase C batch 6 master data):** No new Scaffold ✅. Master-data, hotel profile, and payment-method routes are native Nest controllers. Logo GET still uses `sendBytes`. HOT-01 stays SHIPPED. HOT-REV-01 and HOT-MRZ-01 stay API. HOT-CASH-01 stays SHIPPED. No new AC. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 Nest phase C batch 5 reports):** No new Scaffold ✅. Report routes are native Nest controllers. PDF, XLSX, and the nightly ZIP still use `sendBytes`. HOT-RPT-01/02 stay 🟡 and out of the BE rollup (UAT open; existing negatives are not a new AC). No AC-HOT-RPT ✅. HOT-NA-03 stays SHIPPED. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 Nest phase C batch 4 housekeeping):** No new Scaffold ✅. Housekeeping and duty-schedule routes are native Nest controllers. Floor-sheet PDF still uses `sendBytes`. AC-HOT-HK stays ✅ and is not reopened. AC-HOT-DUTY stays 🟡 (UAT §34b open). Nafta HK deepen stays out of the AC-HOT-HK rollup. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 hotel portal invite token):** No new Scaffold ✅. `POST /api/admin/travel-agencies/:id/portal-invite` reads `SATELLITE_EVENT_SERVICE_TOKEN` from the managed snapshot. Missing value stays 503. Missing staff session stays 401. AC-CP-SECRETS stays 🟡. AC-HOT-AGP stays 🟡. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 Nest phase C batch 3 admin):** No new Scaffold ✅. Admin access and rate routes are native Nest controllers. Ops-wipe still receives the staff session. Contract pricing stays public 410. Email cron stays cron-secret. AC-HOT-RBAC and AC-HOT-PKG-CATALOG stay 🟡 (UAT open; unit negatives are not a PRD AC). AC-HOT-FO stays ✅ and is not reopened. SHIPPED rows HOT-OCC-01, HOT-PC-01, HOT-PKG-01, and HOT-BOOK-01 stay SHIPPED. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 Nest phase C batch 2 guests):** No new Scaffold ✅. Guest routes are native Nest controllers. PII stays a `globalPersonId` on the guest row. AC-HOT-FO stays ✅ and is not reopened. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 Nest phase C batch 1 reservations):** No new Scaffold ✅. Reservation, check-in, check-out, pricing, and pax routes are native Nest controllers. URL, status, and JSON stay on the existing `src/lib` services. AC-HOT-FO stays ✅ and is not reopened. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 HOT-INFOTOUR-01):** No new Scaffold ✅. AC-HOT-INFOTOUR is 🟡 and stays **out of Scaffold BE rollup**. Unit negatives exist (`__tests__/infotour-promo.spec.ts`: complimentary vs guest folio, rooming list, second auto-release writes nothing) but there is no PRD AC sentence and no field UAT. Listing the six routes in `nest/route-manifest.json` is not a new AC. Does not reopen AC-HOT-FO ✅, AC-HOT-CASH ✅, or AC-HOT-PKG-CATALOG 🟡. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-12 group stays on the reservation list):** No new Scaffold ✅. HOT-UI-01 stays SHIPPED deepen. AC-HOT-FO stays ✅ and is not reopened. `GET /api/reports/reservations-grid` no longer drops `Reservation.groupId`. Default scope is all room stays; `scope=individual` / `scope=group` narrow it. Queue chips, dates, sort, and page total use that same set. Unit: `__tests__/list-reservations-grid-pagination.spec.ts`, `__tests__/reservation-list-scope.spec.ts`. ADR hotel-booking-hierarchy. Gate/Pilot unchanged. `hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 MRZ status route):** No new Scaffold ✅. `GET /api/hotel/mrz-scan-status` is on `HotelNativeModule` and in `nest/route-manifest.json`. AC-HOT-MRZ stays 🟡 (UAT-SMOKE §2 3a open; parser/crop/pdf negatives do not close the field AC). Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-10 loyalty control-plane token):** No new Scaffold ✅. Production loyalty balance reads only `CONTROL_PLANE_SERVICE_TOKEN` and throws naming that key when it is missing. Dev/test may still use `SATELLITE_EVENT_SERVICE_TOKEN`. AC-HOT-CM stays 🟡. HOT-CH-01 stays SHIPPED. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-06 channel secret box):** No new Scaffold ✅. AC-HOT-CM stays 🟡 (out of BE rollup). Production requires `HOTEL_SECRET_BOX_KEY`; negative is `__tests__/secret-box.spec.ts` (missing key and placeholder throw; `AUTH_JWT_SECRET` is not used). HOT-CH-01 stays SHIPPED. HOT-CH-02 stays STUB. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-06 Nest API safety net):** No new Scaffold ✅. Nest regressions and the coarse access guard are bugfix / AuthZ, not a new AC. AC-HOT-CASH stays ✅ and is not reopened (folio/tour pay still send the audit header; cashier label is the session when the pay handler opens the shift; negatives stay in `p5-fo-money-negative.spec.ts` and `__tests__/nest-http/regression-fixes.spec.ts`). AC-HOT-AGP, AC-HOT-INT, AC-HOT-RBAC, AC-HOT-TENANT stay 🟡 and out of the Scaffold BE rollup. HOT-05 / HOT-07 / HOT-01 / HOT-CASH-01 / HOT-AGP-01 / HOT-CO-01 / CP-PLACE-01 stay their current COVERAGE status. Gate/Pilot unchanged. `hotel.yaml` untouched. `era-readiness-matrix` N/A (no DELIVERY % or consumer-hook change).


**Closeout (2026-12-05 transfer manifest + FO guest icons):** No new Scaffold ✅. HOT-UI-01 stays SHIPPED deepen: cake per guest with DOB tooltip; transfer icon before the affected guest name with pickup tooltip. AC-HOT-XFER stays ✅ and remains out of Scaffold BE rollup: `TransferOrder` keeps the trip header while passenger rows carry one person/family/group across rooms, one payer stay, booking-time vehicle type, dispatch-time concrete vehicle, board/driver sheet rooms+names, and whole-trip ASK on date-amend / early-out. Negatives stay in `transfer-fleet.spec.ts` + `stay-mobility-sync.spec.ts`; guest app trip pack reads passenger-linked transfers. Gate/Pilot unchanged. `hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-05 transfer manifest second-pass):** No new Scaffold ✅. HOT-UI-01 deepen: fallback guest segment (no `paxGuests`) keeps primary `guestId` so passenger-level transfer icons still match. HOT-XFER-01 deepen: driver sheet prints trip blocks grouped by room + names (not a flat passenger dump). Unit: `__tests__/list-reservations-grid-pagination.spec.ts`. Gate/Pilot/`hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-04 Nest binary exports):** No new Scaffold ✅. HOT-RPT-01/02 stay out of BE rollup (API/SCREEN; UAT open). Nest lift residue: PDF/XLSX/ZIP/HK sheet PDF use Express `sendBytes` (was dead `new Response`); POS shift `204`; cron `401`. NA hub ZIP = fetch+blob. Does not reopen AC rows. Needs hotel image. `hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-12-03 Stage1 F6.H pending pay + PAID closed-actions):** HOT-CASH-02 SHIPPED deepen — `tenders[]`, EXTERNAL CARD; PAID tab + `/closed-actions` (CHANGE_TENDER / REFUND_CASH / TRANSFER_TO_ROOM) PIN+audit shell (`todoVerify` kit fiscal chain). Does **not** reopen AC-HOT-CASH Scaffold ✅; Pilot `[ ]`. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

