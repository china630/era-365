# Hotel — Product Readiness Matrix (one screen)

**Closeout (2026-12-13 e-regv2 and passport scans):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. `/migration` and `/settings/migration` are SCREEN and stay **out of the FO SHOW rollup** (no signed UAT). OpsUI Y on the desk. SatAdmin Y on the settings page (portal login and the saved GMS window). OrgOwner and SuperAdmin —. Passport scans stay OpsUI on the guest card and are not the migration SKU. AC-HOT-EREG stays 🟡 and out of the Scaffold BE rollup, so BE ✅ is not reopened and is not darkened. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` stays `mvp` and `pilot_ready: false`; the notes name the SKU and the settings only. Sell claim unchanged. `era-readiness-matrix` N/A.

**Closeout (2026-12-14 night-audit zero price wording):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. HOT-NA-01 stays SHIPPED. No new screen. A missing or zero night price blocks close while `stopIfZeroNightPrice` is on (the default). COMP and HOUSE are skipped. Policy off continues. Docs only. No new Scaffold ✅. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-14 card stay action business day):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. HOT-CO-01 and HOT-CO-04 stay SHIPPED. No new screen. The reservation card labels early check-out from the open business day, not from the Baku wall day. Unused-nights refund stays on the wall calendar. OpsUI reservation card only. SatAdmin / OrgOwner / SuperAdmin unchanged. AC-HOT-FO stays ✅ and is not reopened. No new Scaffold ✅. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-14 room plan departures):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. No new screen. Room plan default window is yesterday (Asia/Baku). Departures on the first visible day stay visible. An in-house guest whose checkout day has passed stays on the door through today. Nobody is checked out by the plan. No new Scaffold ✅. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-13 group booking operations):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. HOT-BOOK-01 stays SHIPPED / SHOW deepen. No new screen. The group tab still edits shared fields. Bulk dates start with every open room, including in-house. Cancel leaves in-house rooms unchecked and disabled and refuses them (`CANCEL_NOT_PRE_ARRIVAL`). A name-only save does not clear company, booker, or agency. A checkout-only date change keeps each room's check-in. Group create rolls back if a later room fails. Add-room copies payer and booker. OpsUI only. SatAdmin / OrgOwner / SuperAdmin unchanged. AC-HOT-FO stays ✅ and is not reopened. No new Scaffold ✅. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-13 reservation card save):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. HOT-FO-04 and HOT-RST-01 stay API. No new screen. A card save that does not change the hotel dates, room type, or rate plan no longer fails stop-sell, CTA, or min stay. Transfer and package checks run before any write. Guest rows keep their ids. The open form is what commercial amend, check-in, and overlap warnings use. AC-HOT-AMEND and AC-HOT-RST stay 🟡 and are not reopened, so BE ✅ is not darkened. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-13 in-house Dirty door save):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. HOT-FO-04 stays API / SCREEN. No new screen. An in-house card save no longer fails because the occupied door is Dirty. An immediate move onto a vacant Dirty door is still refused. AC-HOT-AMEND stays 🟡 (UAT §35 open) and is not reopened, so BE ✅ is not darkened. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-13 cross-class room move confirm):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. HOT-FO-04 stays API / SCREEN. No new screen. Confirming who pays on the reservation card sends `settlement` once; a second refusal is a toast. AC-HOT-AMEND stays 🟡 (UAT §35 open) and is not reopened, so BE ✅ is not darkened. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-13 removed companion check-in):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. No new screen. Check-in no longer asks for a guest who was removed from the stay. OpsUI reservation card only. SatAdmin / OrgOwner / SuperAdmin unchanged. AC-HOT-FO stays ✅ and is not reopened. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`). `era-readiness-matrix` N/A.

**Closeout (2026-12-12 group booker quick-create):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. HOT-BOOK-01 stays SHIPPED / SHOW deepen: the group booker field and allotment pickup add a missing guest without leaving the form. No new screen. OpsUI only. SatAdmin / OrgOwner / SuperAdmin unchanged. AC-HOT-FO stays ✅ and is not reopened. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`). `era-readiness-matrix` N/A.

**Closeout (2026-12-12 UI pixel diffs):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. On-demand Linux screenshots cover transfers, guest create, passport scanner, room booking, rooms, folio, and room types. No new screen. No new Scaffold ✅. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-12 UI geometry smoke):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. A Playwright bounding-box check covers the transfer form, guest card, room booking, rooms, folio, and room types. No new screen. No new Scaffold ✅. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-12 transfer stay picker):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. HOT-XFER-01 stays SHIPPED / SCREEN deepen: one stay search, in-house stays are not hidden behind later arrivals, party guests match `?guestId=` and the search. No new screen. AC-HOT-XFER stays ✅ and is not reopened. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-12 group stays on the reservation list):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. HOT-UI-01 stays SHIPPED / SHOW deepen: group room stays appear on `/fo/reservations` with a group badge. No new screen. AC-HOT-FO stays ✅ and is not reopened. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-11 T-53 unified task engine):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. `/hk/service-tasks` is SCREEN and stays **out of the FO SHOW rollup** (no signed UAT). AC-HOT-TASK stays 🟡 and out of the Scaffold BE rollup, so BE ✅ is not reopened and is not darkened. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-11 T-52 guest payment adapter):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. `/settings/payments` and the folio actions are SCREEN and stay **out of the FO SHOW rollup** (no signed UAT). AC-HOT-PAY stays 🟡 and out of the Scaffold BE rollup, so BE ✅ is not reopened and is not darkened. Live banks stay STUB. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-11 T-51 open API and webhooks):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. `/settings/open-api` is SCREEN and stays **out of the FO SHOW rollup** (no signed UAT). AC-HOT-OPEN stays 🟡 and out of the Scaffold BE rollup, so BE ✅ is not reopened and is not darkened. AC-HOT-INT stays 🟡. Locks stay STUB. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-11 T-50 rate matrix and Channex ARI drain):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. `/settings/rate-restrictions` is SCREEN and stays **out of the FO SHOW rollup** (no signed UAT). AC-HOT-RST stays 🟡 and out of the Scaffold BE rollup, so BE ✅ is not reopened and is not darkened. HOT-CH-02 stays STUB. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-11 T-49 buildings, room content, website):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. New screens are SCREEN and stay **out of the FO SHOW rollup** (no signed UAT). AC-HOT-BLD and AC-HOT-SITE stay 🟡 and out of the Scaffold BE rollup, so BE ✅ is not reopened and is not darkened. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A (no consumer-hook or strict SHIPPED % change; the DELIVERY line is `[~]`).

**Closeout (2026-12-11 T-48 GMS OTP, online check-in, clinic alarm):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. New screens are SCREEN and stay **out of the FO SHOW rollup** (no signed UAT). Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 card and loyalty token at call time):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-10 Nest phase C batch 13 remaining desks):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. The remaining hotel HTTP desks moved to native Nest controllers. Guest-request stays public. Recurring PUT stays cron-secret. Guest-app token routes stay bearer checks. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (gate and sell unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 page column):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Chrome only: the title and the body share the header inset. The room plan stays full width of that column. No new screen. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (gate and sell unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 Nest phase C batch 12 banquets, FO, groups, rooms):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. Banquet, front-office, group, and room HTTP moved to native Nest controllers. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (gate and sell unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 Nest phase C batch 11 auth, public, cron, night audit):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. Auth, public, cron, notification, and night-audit HTTP moved to native Nest controllers. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (gate and sell unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 Nest phase C batch 10 tours, POS, PMS, procedures):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. Tour, POS, PMS, procedure, spa, and medical HTTP moved to native Nest controllers. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (gate and sell unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 Nest phase C batch 9 integrations, internal):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. Integration and internal HTTP moved to native Nest controllers. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (gate and sell unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 Nest phase C batch 8 distribution, agency, companies):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. Distribution, agency, and company HTTP moved to native Nest controllers. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (gate and sell unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 Nest phase C batch 7 folios, cash, settlement):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. Folio, front-cash, and settlement HTTP moved to native Nest controllers. Money behaviour is unchanged. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (gate and sell unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 Nest phase C batch 6 master data):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. Master-data and hotel-profile HTTP moved to native Nest controllers. HOT-01 stays SHIPPED. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (gate and sell unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 Nest phase C batch 5 reports):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. Report HTTP moved to native Nest controllers. HOT-RPT-01 and HOT-RPT-02 stay API. HOT-NA-03 stays SHIPPED. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (gate and sell unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 Nest phase C batch 4 housekeeping):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. Housekeeping and duty HTTP moved to native Nest controllers. HOT-HK-01 through HOT-HK-06 and HOT-DUTY-01 stay API. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (gate and sell unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 hotel portal invite token):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. The agency portal invite reads the service token from the managed store. Rollup stays 🟡 because Pilot lab and Pilot field are open. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-10 Nest phase C batch 3 admin):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. Admin HTTP moved to native Nest controllers. Capability layers stay as they were (HOT-RBAC-01 / HOT-07 / HOT-AUD-01 / HOT-PKG-05 / HOT-GST-01 API; HOT-OCC-01 / HOT-PC-01 / HOT-PKG-01 / HOT-BOOK-01 SHIPPED). Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (gate and sell unchanged). `era-readiness-matrix` N/A.

**Closeout (2026-12-10 Nest phase C batch 2 guests):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. Guest HTTP moved to native Nest controllers. Rollup stays 🟡 because Pilot lab and Pilot field are open. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-10 Nest phase C batch 1 reservations):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. No new screen. Reservation HTTP moved to native Nest controllers; the FO SHOW rollup is unchanged. Rollup stays 🟡 because Pilot lab and Pilot field are open. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-10 HOT-INFOTOUR-01):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Infotour promo is API only (no new screen) and stays **out of the FO SHOW rollup**. Rollup stays 🟡 because Pilot lab and Pilot field are open (worst layer). `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md) §3.4  
**Purpose:** answer «readiness / can we show / sell?».  
**Not the same as** [`Hotel-Implementation-Matrix.md`](./Hotel-Implementation-Matrix.md) (= Scaffold BE / AC only).  
**Not** [`READINESS_MATRIX.md`](../READINESS_MATRIX.md) (engineering API/DELIVERY %).

**Sources:** Sprint-Index · Implementation-Matrix · UAT-SMOKE · COVERAGE · Pilot · [`docs/editions/hotel.yaml`](../editions/hotel.yaml)

**Legend:** ✅ · 🟡 · ❌/`[ ]` · ⏸ external · `n/a`  
**Row rollup** = worst(Gate, BE, UI, Demo/TE, Pilot lab, Pilot field) — not BE alone.

**Closeout (2026-12-13 MRZ guest card):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup unchanged (Pilot field open). HOT-MRZ-01 stays API/SCREEN, not SHOW. An AZ ID serial is not a FIN and is not written to `passportNo`. A scan upserts one document per number. ICAO `D` maps to `DE`. Check digits run before a guest match. A failed check needs an explicit confirm. No new screen. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-12 MRZ preview zoom):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup unchanged (Pilot field open). HOT-MRZ-01 stays API/SCREEN, not SHOW. The scanner can zoom a large passport and crop the MRZ from the source bitmap. No new screen. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-12 MRZ AZ FIN):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup unchanged (Pilot field open). HOT-MRZ-01 stays API/SCREEN, not SHOW. Scan fields include FIN; the guest row receives the FIN and the document number. No new screen. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-10 MRZ status route):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup unchanged (Pilot field open). HOT-MRZ-01 stays API/SCREEN, not SHOW. No new screen. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-10 loyalty control-plane token):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup unchanged (Pilot field open). No new screen. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-06 channel secret box):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell **unchanged**. Rollup unchanged (Pilot field open). No new screen. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-06 Nest API safety net):** No new screen. Hotel line rollup stays Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Nest fixes (login host probe, import and ops-wipe session, agency token, folio/tour pay audit, IBE CORS, empty checkout, S2S 401, default-deny, placement 423) do not lift Demo, Pilot, or sell. HOT-06 stays HEADLESS — do not lift SHIPPED. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-03 Stage1 F6.H pending tenders + PAID closed-actions):** HOT-CASH-02 deepen — multi-tender + EXTERNAL card; PAID tab + closed-actions PIN+audit shell. Cash/CL SHOW rollup unchanged (signed demo still §6b). Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell **unchanged**. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-01 Elektraweb bridge disabled → 503):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. HOT-06 HEADLESS reliability only (`retryable:false`) — **do not** lift Demo/Pilot/sell / SHIPPED. Rollup unchanged. `hotel.yaml` untouched. Needs hotel image. `era-readiness-matrix` N/A.

**Closeout (2026-12-05 transfer manifest + FO guest icons):** HOT-XFER-01 stays SHIPPED **SCREEN** / out of SHOW: one trip may carry one person/family/group across rooms, one payer stay, booking-time vehicle type, dispatch-time concrete vehicle, board/driver sheet rooms+names, and whole-trip ASK on amend / early-out. HOT-UI-01 stays SHIPPED / SHOW deepen: cake per guest with DOB tooltip; transfer icon before the affected guest name with pickup tooltip. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index updated; `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-05 transfer manifest second-pass):** Same rollup. HOT-UI-01 deepen: primary guest without pax rows still gets passenger-level transfer icon via `guestId`. HOT-XFER-01 deepen: driver sheet trip/room grouping. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-04 Nest binary exports):** HOT-RPT-01/02 + HOT-HK-03 floor PDF + HOT-NA-03 ZIP button deepen. Nest Express `sendBytes` for ZIP/PDF/XLSX/HK sheet; NA hub fetch+blob. Stays SCREEN / API (not SHOW/SHIPPED for RPT). Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Needs hotel image. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-28 HOT-PKG-05 second-pass):** sole MEDICAL auto-stamp + FO min/max nights + catalog compose (no hardcode FO filter). HOT-PKG-05 stays API / SCREEN. AC-HOT-PKG-CATALOG 🟡. Capability layers unchanged (BE 🟡 / UI 🟡 / Demo ❌). Hotel line rollup stays Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-27 sanatorium catalog / door filter / pricing hub):** HOT-PKG-05 API / SCREEN. AC-HOT-PKG-CATALOG 🟡 out of BE rollup. Capability layers: BE 🟡 / UI 🟡 (SCREEN) / Demo ❌ — not SHOW/SHIPPED. Hotel line rollup stays Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 Baku stay nights):** The reservation card, group booking, tariff, guest stay total, contract nights consumed, booking report, analysis length of stay, plan daily split, legacy quote, and the commission fallback use the Baku civil difference (arrival included, checkout morning not a night). 14:00/12:00 stays keep the same count. No new screen. Gate / BE / UI / Demo / Pilot / Edition `mvp` / Sell unchanged. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-26 Nest query URL):** Reservation list and the other hotel Nest handlers that read `requestUrl` build it from the Express URL. No new screen. Gate / BE / UI / Demo / Pilot / Edition `mvp` / Sell unchanged. Not on the droplet until the next hotel image. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-15 Opera inventory + Avl matrix + second-pass):** HOT-FO-01/02 SHIPPED deepen / SHOW. Avl may be negative vs base; Sold/Phys; last-slot assign OK; sell still base+overbook. Create-fail copy no longer says «Avl > 0». AC-HOT-FO stays ✅. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index honesty note only; `hotel.yaml` untouched. Needs hotel image. `era-readiness-matrix` N/A.

**Closeout (2026-11-14 FO list/Status Giriş·Çıxış = business stamps):** HOT-UI-01 SHIPPED deepen / SHOW. Columns on reservations + in-house + FO Status prefer business stamps when present. AC-HOT-FO stays ✅. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched. Needs hotel image. `era-readiness-matrix` N/A.

**Closeout (2026-11-14 FO business-day CI/CO stamps + second-pass):** HOT-UI-01 / HOT-NA-01 stay SHIPPED deepen. List/Status realized aligned; FO Status + reservation-times default to open business day. AC-HOT-FO stays ✅. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched. Needs migration + hotel image. `era-readiness-matrix` N/A.

**Closeout (2026-11-11 guest app cycles 2–3):** AC-HOT-GUEST-APP 🟡 out of BE rollup. HOT-GUEST-APP-01/02 API/SCREEN. Gate ✅ / BE 🟡 / UI 🟡 / Demo ❌ / Pilot [ ] / Edition `mvp` / Sell unchanged. `hotel.yaml` untouched. `READINESS_MATRIX` N/A. Line rollup stays the existing worst layer.

**Closeout (2026-11-11 guest app cycles 4–10 + second-pass):** AC-HOT-GUEST-APP-REQ 🟡 out of BE rollup. HOT-GUEST-APP-03…08 API/SCREEN (Guests Ops stay-orders/family; phone family link; `KIND_DISABLED`). Gate ✅ / BE 🟡 / UI 🟡 / Demo ❌ / Pilot [ ] / Edition `mvp` / Sell unchanged. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-11 guest app harden):** AC-HOT-GUEST-APP-HARDEN 🟡 out of BE rollup. HOT-GUEST-APP-01…10 API/SCREEN (Ops send-to-phone; Care/offline/alarm/bell/folio/board/notify/MRZ/EAS). Gate ✅ / BE 🟡 / UI 🟡 / Demo ❌ / Pilot [ ] / Edition `mvp` / Sell unchanged. `hotel.yaml` untouched. UAT template open — no SHOW/SHIPPED.

**Closeout (2026-11-11 guest app product polish):** `apps/guest-app` screen split + trip-phase Today + auth block + Care/Trip/Bell/Hotel lists + az/ru/en product copy. HOT-GUEST-APP-01…10 stay API/SCREEN (deepen only). Gate ✅ / BE 🟡 / UI 🟡 / Demo ❌ / Pilot [ ] / Edition `mvp` / Sell unchanged. `hotel.yaml` untouched. UAT unsigned — no SHOW/SHIPPED.

**Closeout (2026-11-13 guest exchange on the hotel image):** Nest tenancy import + public redirect rewrite. Overlay chrome is not in this image. HOT-GUEST-APP-01…10 stay API/SCREEN. Gate ✅ / BE 🟡 / UI 🟡 / Demo ❌ / Pilot [ ] / Edition `mvp` / Sell unchanged. Rollup unchanged. `hotel.yaml` untouched. Not SHOW/SHIPPED.

**Closeout (2026-11-13 guest stay surface):** Today shows stay, board, folio lines, transfers. Trip adds guest laundry and tour seats. HOT-GUEST-APP-01/04/10 stay API/SCREEN. Gate ✅ / BE 🟡 / UI 🟡 / Demo ❌ / Pilot [ ] / Edition `mvp` / Sell unchanged. Rollup unchanged. `hotel.yaml` untouched. Not SHOW/SHIPPED. New routes are not in image `dev-8ebca44`.

**Closeout (2026-11-10 access denied):** A missing screen grant opens `/access-denied`. HOT-RBAC-01 stays API / SCREEN. AC-HOT-RBAC stays 🟡. Gate / BE / UI / Demo / Pilot / Sell unchanged.

**Closeout (2026-11-10 hotel catalog v8):** booking room-type and contract lists, folio charge codes, and lookups on guest, banquet, and concierge screens have their own read keys. HOT-RBAC-01 stays API / SCREEN. AC-HOT-RBAC stays 🟡. Gate / BE / UI / Demo / Pilot / Sell unchanged.

**Closeout (2026-11-10 hotel catalog v7):** stored `admin:master_data` is removed and the row is hidden. Rate and lookup lists on a booking have their own read keys. Catalog GET no longer accepts reservation or folio read. HOT-RBAC-01 stays API / SCREEN. AC-HOT-RBAC stays 🟡. Gate / BE / UI / Demo / Pilot / Sell unchanged.

**Closeout (2026-11-10 settings screen pairing):** any catalog admin key opens `screen:settings`, not only `admin:master_data`. HOT-RBAC-01 stays API / SCREEN. AC-HOT-RBAC stays 🟡. Gate / BE / UI / Demo / Pilot / Sell unchanged.

**Closeout (2026-11-10 hotel catalog v6):** HOT-RBAC-01 stays API / SCREEN (not SHOW). Rates, seasons, yield, and the other settings catalogs are their own keys. Meal plans, booking sources, and the rack room list no longer use reservation read. `admin:master_data` is not checked. AC-HOT-RBAC stays 🟡. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-11-10 hotel catalog v5):** HOT-RBAC-01 stays API / SCREEN (not SHOW). Dispatch, migration registrations, room catalog, stock, hotel profile, and agency/company cards have their own keys. Passport scan is `api:guests.mrz`. Rates and yield stay on `admin:master_data`. AC-HOT-RBAC stays 🟡. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-11-10 hotel entity grants):** HOT-RBAC-01 stays API / SCREEN (not SHOW). `/settings/access` is an entity grid. Guest, banquet, concierge, tours, transfers, fleet, POS, and spa-place read no longer share `reservations.*`. Catalog v4 expands old grants once. AC-HOT-RBAC stays 🟡. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-11-09 sanatorium admit before check-in):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Same reservation card. The admit item shows on the arrival day only; a guest missing the check-in identity fields is refused with that field list under a sanatorium-admit title and is not checked into the hotel. HOT-FO-07 stays API, not a Demo or Pilot lift. `hotel.yaml` untouched. Needs migration `20261109160000_clinic_admitted_at`.

**Closeout (2026-08-04 UI deepen):** UI ✅ · Demo / TE ✅ (`reports/hotel-demo-te-signoff.md`). Scaffold BE remains ✅. Pilot lab/field open — do **not** claim GA; edition stays `mvp`.

**Closeout (2026-11-11 transfer+tour stay lifecycle + second-pass):** HOT-XFER-01 / HOT-TOUR-01 stay SHIPPED **SCREEN** (out of SHOW). Stay cancel auto; date ASK; early-out OUT only when early; RESERVED tour drop; card chips; stay-open readable with `reservations.read`. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index S-28 [x]; `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-11 reservation list icons):** HOT-UI-01 stays SHIPPED. Car and laundry icons on `/fo/reservations`. No new Scaffold ✅. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-11-02 lifecycle outbox):** HOT-PKG-04 stays API. AC-HOT-PKG-PAX stays 🟡. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/hotel.yaml` unchanged.

**Closeout (2026-11-05 compliment / house use):** Room and package nights post 0. Compliment credits posted lodging; house use credits the open folio. Early checkout does not reverse those credits. HOT-NA-01 and HOT-CO-04 stay SHIPPED. HOT-PKG-03 stays API. AC-HOT-PKG-COMPOSE and AC-HOT-CO-EARLY stay 🟡. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-11-10 in-house room swap):** HOT-FO-04 stays API. AC-HOT-AMEND stays 🟡. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-11-05 cross-class door):** HOT-FO-04 stays API. AC-HOT-AMEND stays 🟡. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-11-05 from-date plan CTA):** HOT-FO-04 stays API (label + layout only). AC-HOT-AMEND stays 🟡. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-11-05 checkout tables):** Category columns are a table; stay balance sits under the blocks. Sanatorium procedure chips are tables (open paid, and every procedure on the fact chip). Duplicate payment allocation is skipped. HOT-CO-01 stays SHIPPED. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-11-05 org payment methods):** Hotel desks consume orch Sync catalog (HOT-CASH-01 deepen). Catalog SoR is Platform CP-PAY-METHODS-01 API. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-11-05 department schedules):** HOT-DUTY-01 SCREEN/API (not SHOW). AC-HOT-DUTY 🟡 out of BE rollup. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index S-29 [~]; `hotel.yaml` untouched. Second-pass: `screen:schedules` page map + settingsAccess i18n + binding `orgUnitOptions` — no Gate/Demo/Pilot/Sell flip.

**Closeout (2026-11-07 guest phone polish):** HOT-GST-01 stays API. Guest card + contacts polish phone via kit `normalizePersonPhone` (toast needs_region/conflict/invalid; international never rewritten). AC-HOT-GST-PHONE 🟡. SCREEN deepen only — not SHOW. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-12-09 passport MRZ staff):** HOT-MRZ-01 stays API / SCREEN, not SHOW. The button is on for `api:guests.mrz` when Settings → Integration enables MRZ and `hotel_passport_scan` is on the org. Module off keeps a disabled control. Platform super-admin still scans while the module is on. AC-HOT-MRZ stays 🟡. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged.

**Closeout (2026-11-06 passport MRZ):** HOT-MRZ-01 is API. The scanner is a modal on the guest card and the stay guest row, platform super-admin only. AC-HOT-MRZ stays 🟡 (parser negative in `__tests__/mrz-parse.spec.ts`; UAT-SMOKE §2 3a open). Shared passport with a different name attaches that card and does not overwrite names. `GuestDocument.mrzNameField` stores the raw ICAO name; match order is raw MRZ → passport → exact name → translit/typo/metaphone (confirm-only). Catalog `hotel_passport_scan` is 19 AZN and is not entitled. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched. HOT-GST-01 stays API (dedup name fold + similar-name / metaphone groups stay confirm-only).

**Closeout (2026-11-09 MRZ crop fix):** HOT-MRZ-01 stays API / SCREEN (not SHOW). Crop selection no longer collapses to a point (pointer window listeners for mouse+touch; img not draggable; Read requires ≥8px + image load; file replace/close revokes blob; `mrz-crop-rect` suite). AC-HOT-MRZ stays 🟡 (UAT-SMOKE §2 3a still open). Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-11-10 MRZ PDF + skew):** HOT-MRZ-01 stays API / SCREEN (not SHOW). Scanner accepts photo or PDF (first page via pdfjs); crop has skew angle −45…+45 and samples a rotated region before OCR. Second-pass: Docker builder/dev copy `pdf.worker.min.mjs` (deps `--ignore-scripts`); unsupported file types and image decode errors toast and clear. AC-HOT-MRZ stays 🟡 (UAT-SMOKE §2 3a still open). Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-11-06 duty UX deepen):** HOT-DUTY-01 stays SCREEN/API (chip assign, week chrome, copy week, axes settings) — **not SHOW**. AC-HOT-DUTY 🟡. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. `hotel.yaml` untouched. Second-pass: copy replace guard + skip retired axes on copy + ops subtitles — no Gate/Demo/Pilot/Sell flip.

**Closeout (2026-11-10 schedules IA):** Schedules section moved last before Settings; HK roster only there; P2002-safe binding/axes/week seed; board settings collapsed; sidebar best-href for `/hk/roster`. HOT-DUTY-01 stays SCREEN/API — **not SHOW**. AC-HOT-DUTY 🟡. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. `hotel.yaml` untouched. Second-pass: kit `sectionOwnsBestHref` + week create race — no Gate/Demo/Pilot/Sell flip.

**Closeout (2026-11-04 deposit / surplus / party money):** Folio tab takes a deposit for one guest. Checkout surplus is return change or carry to another stay. Party save refuses a guest who still has a payment or a HELD deposit; transfer of that money is on the same folio form. Planned paid procedures are on the folio tab. HOT-CASH-03 stays API. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-11-04 folio chrome):** The reservation folio tab no longer shows the ERA Finance boundary banner. Deep links stay on invoice report, agency ledger, company ledger, unsettled departures, and stock. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

**Closeout (2026-12-14 clinic consumable business day):** `GET /api/internal/v1/business-date` is the open day clinic stamps on consumables. The route is in `nest/route-manifest.json`. Unknown SKU still rejects the day document. No new Scaffold ✅. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Rollup stays Pilot open (worst layer). `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-11-04 City Ledger night handoff):** Checkout leaves company/agency debt `PENDING_AR`. Night audit transfers only when Finance already has the VÖEN card; otherwise it queues a card request. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

---

## Line summary (SSOT readiness)

| Edition | Gate | Scaffold BE | UI | Demo / TE | Pilot lab | Pilot field | Edition | Sell / show |
|---------|------|-------------|----|-----------|-----------|-------------|---------|-------------|
| **Hotel** | ✅ | ✅ | ✅ | ✅ | [ ] | [ ] | `mvp` | mvp showable — do not claim GA; Pilot open; KKM STUB |

---

## UI (short)

**UI class rollup:** SHOW — HOT-06 Elektraweb bridge is **HEADLESS** (extension) — [UI-COVERAGE-BOARD.md](./UI-COVERAGE-BOARD.md). This table is sell/show; «is there a screen?» lives on the board.

| Surface | Path | Level |
|---------|------|-------|
| FO / front desk | chessboard, card, `/availability`, `/fo/reservations`, `/fo/in-house`. Avl follows the assigned door; an unassigned stay still holds the sold type. Sell cap is the type quota plus its overbook, inside the house cap (both default 0). Create, group save, and the chessboard toast type cap, house cap, stop-sell, and room conflict. Card save clamps the room-plan bar to the header checkout. Civil dates on lists and the card render `дд.мм.гггг` (incl. Guests birthAge and Avl night column); transfer chips / checkout OUT use `дд.мм.гггг чч:мм`; the executive date control is `DatePicker`; the forecast axis is `дд.мм`. Pickers stay `YYYY-MM-DD`. Reservations list: children column, departed names muted+strike, Res.ID copy, party channel shows agency/walk-in **and** company when both set, click=select / dblclick=card. In-house list: live party rows incl. children + Res.ID copy. Card left column uses group-boxes; Travel agent / Company strip; payer and Gross/Net on one row (contract locks the basis); NET discounts the room charge and the package night that replaces it (contract percent, else agency percent; no percent leaves the tariff); Müqavilə only when payer is agency/company (hint + B2B link, no FO create). Company/contract attach keeps an already chosen FO medical package (does not force Infotur; GroupBooking same); medical room types ignore meal stamp so OTAXHP stays listed; package switch drops an off-grid charged type; medical FO package beside corp skips the rate≠contract toast; sellable without a contract allotment row uses hotel inventory (`NO_ALLOTMENT_BAR`). Guests tab: attach/create guest keeps the clicked row (no wipe on guest-card save; party PATCH; hydrate syncs age counters; persist-fail toast). `CatalogField` SEARCHABLE dismisses on outside click / Escape / clear. Does not move Gate, UI ✅, Demo ✅, Pilot, or edition. Mixed medical packages: save, night audit, and the open card use one compose; a duplicate group code toasts `GROUP_CODE_TAKEN`. `/fo/groups` is one row per group; the saved card opens on Group (all N) for shared fields and edited dates (in-house rooms stay in the default date ticks) and cancel of pre-arrival rooms (in-house stays are unchecked, disabled, and not cancelled) | ✅ |
| Shared twin (HOT-FO-03) | card Assignment + `/fo/room-plan` + rack badge. In-house suggestions use today through checkout | SCREEN (out of FO SHOW rollup until UAT-SMOKE §30). Does not move Gate, UI ✅, Demo ✅, Pilot, or edition |
| Stay amendment (HOT-FO-04) | pricing tab + product-from-date wizard + room history. In-house move uses today through checkout. Before check-in the room changes immediately when the dates are free; no move plan. An in-house move still waits on a dirty or occupied door; that PENDING plan is listed on the card. **Room no.** lists doors of physical type Given\|\|Room type only (`WRONG_TYPE` blocked). Who pays is asked when the door class differs from the charged type; confirm sends that answer once against the room loaded from the server. A repeat refusal is a toast. Saving a tariff, an Elektra upsert, and an OTA modify move the slice plan from the first open night. The charged type stays unless the guest pays the new class | SCREEN (out of FO SHOW until UAT-SMOKE §35). Does not move Gate, UI ✅, Demo ✅, Pilot, or edition |
| Sanatorium packages (HOT-PKG-05) | `/settings/sanatorium-packages` + FO Guests/Rate (gate `hotel_medical_sanatorium`; ≥2 column / =1 auto-stamp; min/max nights) + policies#pricing hub | SCREEN / 🟡 — catalog SoR; not SHOW; UAT open. Does not move Gate, Demo, Pilot, or Sell |
| Infotour variants (HOT-INFOTOUR-01) | no screen — `POST /api/infotour/*` and cron | NONE / API — rooming and promo charges have no SatAdmin page. Out of FO SHOW. Does not move Gate, UI ✅, Demo ✅, Pilot, or Sell |
| GMS email-OTP (HOT-GMS-01) | `/migration` dialog | SCREEN / API — staff queue only. Live mailbox silent. Out of FO SHOW. Does not move Gate, UI ✅, Demo ✅, Pilot, or Sell |
| Buildings and website (HOT-BLD-01, HOT-SITE-01) | `/settings/buildings`, master data, `/settings/website-builder` when on, public `/site/[slug]` | SCREEN / API — website default off. Out of FO SHOW. Does not move Gate, UI ✅, Demo ✅, Pilot, or Sell |
| Task engine (HOT-TASK-01) | `/hk/service-tasks` | SCREEN / API — checklist, SLA, storage photo keys. Out of FO SHOW. Does not move Gate, UI ✅, Demo ✅, Pilot, or Sell |
| Open API and webhooks (HOT-OPEN-01) | `/settings/open-api` | SCREEN / API — partner routes are not a staff actor. Out of FO SHOW. Locks stay STUB. Does not move Gate, UI ✅, Demo ✅, Pilot, or Sell |
| Guest payments (HOT-PAY-01) | `/settings/payments`, reservation folio, public `/pay/mock/[intentId]` | SCREEN / API — mock acquirer only. Out of FO SHOW. Live banks stay STUB. Does not move Gate, UI ✅, Demo ✅, Pilot, or Sell |
| Online check-in (HOT-OCI-01) | `/settings/guest-modules`, reservation card, `/fo/online-checkin` when on, public `/online-checkin/[token]` | SCREEN / API — default off. Out of FO SHOW. Does not move Gate, UI ✅, Demo ✅, Pilot, or Sell |
| Rate and restrictions (HOT-RST-01) | `/settings/rate-restrictions`; card and group booking refuse a closed stay | SCREEN / API — bulk edit and Channex enqueue. Out of FO SHOW. Does not move Gate, UI ✅, Demo ✅, Pilot, or Sell |
| Clinic load alarm (HOT-CLINIC-ALARM-01) | `/settings/guest-modules`; executive warning only when on | SCREEN / API — default off, Nafta stays silent. Out of FO SHOW. Does not move Gate, UI ✅, Demo ✅, Pilot, or Sell |
| Depart guest (HOT-FO-05) | Guests ⋮ DepartGuestModal. Opening the stay does not recreate a closed folio for a departed guest. Saving the stay keeps the departure | SCREEN (out of FO SHOW until UAT-SMOKE §43). Does not move Gate, UI ✅, Demo ✅, Pilot, or edition |
| Move guest (HOT-FO-06) | MoveGuestModal | SCREEN (out of FO SHOW until UAT-SMOKE §44). Dialog copy az/ru/en. Does not move Gate, UI ✅, Demo ✅, Pilot, or edition |
| Cash / CL | `/folio/[id]`, `/front-cash/pending`, `/front-cash/agency-ledger`, `/front-cash/company-ledger`, `/operations` | ✅ signed demo. Accept payment by cashier category (Yaşayış/Klinika/F&B/Digər) + pocket; amount may exceed that category's open debt (surplus is credit for later nights of the same category); empty method until chosen; mid-stay **Return category credit** (FIFO inside category) on folio cash bar + FO header; header category spends + one stay net; folio Kateqoriya column; one open pocket per guest. Checkout nets categories per pocket. Each non-zero folio is its own checkout block (services and payments by category). Credit on any open folio is returned in that block. Open and executed procedures are chips in the same dialog. Folio tab takes a deposit. Deposit transfer is on the same folio form (other open stays of this guest). **2026-12-03:** pending multi-tender + EXTERNAL card deepen (Stage1 F6.H) — new-path UAT open; does not move Gate/UI/Demo/Pilot/Edition (UAT §27 1c re-sign + §29 1a still open; HOT-CASH-03 stays API) |
| Agency commission (HOT-AG-COMM) | `/distribution/agency-commission` (+ Finance CP card / purchase pay batch id) | SCREEN — statement from/to `дд.мм.гггг`; accrual/statement/forecast/hold-release + Finance submit/pay sibling; out of Cash/CL SHOW rollup until Demo/TE. Gate/Pilot/edition unchanged (`mvp`, `pilot_ready: false`) |
| Night audit (HOT-NA-01/02) | `/night-audit` | ✅ SHIPPED. 2026-10-28: stop-step reservation refs + Open card (folio/price/due/arrival); PAID pending without `revenueCode` fails with source refs (no `UNKNOWN`). Banner and year-end dates render `дд.мм.гггг`. 2026-11-04: Step 3b hands PENDING_AR to Finance when the VÖEN card exists; a missing card is an exception line and the folio stays. 2026-11-05: compliment and house use post a zero night (room or package) and do not stop the audit. Does not move Gate, UI ✅, Demo ✅, Pilot, or edition |
| Unsettled CL (HOT-CO-05) | `/front-cash/unsettled-departures` | SCREEN — checkout column `дд.мм.гггг`; out of Cash/CL SHOW rollup until Demo/TE; does not move Gate, Pilot, or edition |
| Finance→Hotel CL pay (HOT-CL-07) | no new hotel screen (Finance allocate / bank match → `payment-applied`) | NONE / API — HEADLESS handoff; unsettled clears when SETTLED. Does not move Gate, UI ✅, Demo ✅, Pilot, or edition |
| Early unused-nights refund (HOT-CO-04) | checkout confirm (folio + chessboard) | ✅ SHIPPED |
| Guest tours (HOT-TOUR-01) | `/tours` (grid+roster/edit modals), `/fleet`, `/settings/policies#tours`, bare print; card tour chip | SCREEN — print day `дд.мм.гггг`; boarding-first; RESERVED drop on early-out/cancel; room live. Out of SHOW. Stay-lifecycle 2026-11-11: Gate/UI/Demo/Pilot/Edition unchanged |
| Transfers (HOT-XFER-01) | `/transfers` + card chips; stay-preview/apply | SCREEN — trip header + passenger manifest: one person/family/group across rooms; one payer stay; booking-time vehicle type; dispatch-time concrete vehicle; board/driver sheet rooms+names; amend and early-out ASK on the whole trip. Airport = `?hasFlight=1`. **2026-12-12:** one stay search; `IN_HOUSE` is not hidden behind later arrivals; party guests match search and `?guestId=`; selected guests are compact rows. Out of SHOW; Gate/Pilot/edition unchanged |
| B2B / MICE | `/distribution/contracts`, allotment, `/banquets*` | ✅ — icon actions; explicit party type; Cancel/Expire; terminal allotments read-only; gross/net + i18n; card room payer; FO sellable uses contract allotment when a quota row exists, else hotel inventory (`NO_ALLOTMENT_BAR`) with contract still tagged. Open debts SC-REST/DEP/REL — not claimed. Gate/Pilot/edition unchanged |
| Agency portal (extranet) | `/agency/*` + FO `/fo/agency-inbox` | SCREEN / 🟡 (HOT-AGP API; not SHOW — no Demo-TE) |
| HK / admin | HK MVP Dirty/Clean/Inspected, `/admin/*` | ✅ |
| Nafta HK deepen | `/hk` `/hk/rooms` `/hk/mobile` `/hk/roster` `/hk/rotation` `/hk/laundry` `/hk/forecast` `/hk/discrepancy` (+ closed-rooms, maids, minibar, consumption, `/fo/laundry`, `/settings/laundry-catalog`, policies#hk, policies#laundry) | SCREEN / 🟡 (not SHOW — UAT §34 open). Soft sort + room#; void IN_PLANT; laundry catalog + nullable prices + intake/due policy; FO amount; stay linen edit-only; maids edit/unlink; discrepancy create modal; playbook one-PRIMARY + filter bars; kit table/card shell (`rounded-2xl`). Closeout 2026-11-09 (settings menu only): Gate/UI/Demo/Pilot/Edition unchanged (rollup = Pilot open → mvp, not GA) |
| Passport MRZ (HOT-MRZ-01) | guest card scanner + stay guest row | SCREEN — staff with `api:guests.mrz` when the integration flag and `hotel_passport_scan` are on; disabled when the module is off; super-admin keeps access while the module is on. PDF + skew angle 2026-11-10. 2026-12-12: TD1/TD2/TD3, editable FIN, FIN saved on `GuestDocument`. 2026-12-12 preview zoom 100–500%, pan, natural-pixel MRZ crop. 2026-12-13: an AZ ID serial is not a FIN and is not written to `passportNo`; one document upsert per number (expiry, issuing country, type); ICAO `D`→`DE`; check digits before match; a failed check needs an explicit confirm. Not SHOW; UAT open. Does not move Gate, Demo, Pilot, or Sell |
| Guest phone app (HOT-GUEST-APP-01…10) | Guests tab + `apps/guest-app` Today (stay, board, folio, transfers) and Trip (orders, laundry, tours). Image `dev-8ebca44` has the tenancy fix only; laundry/tour guest routes are not in that image. 2026-12-12 phone MRZ parse returns TD1/TD2/TD3 and a personal number; Today still stores the document number. | SCREEN / 🟡 — field guest; UAT unsigned; not SHOW / not SHIPPED. BE/UI stay SCREEN. Rollup stays the line worst layer (Pilot field open). Does not move Gate, Demo, Pilot, or Sell |
| Guest phone polish (HOT-GST-01) | guest card Identity draft + contact modal + save | SCREEN deepen — toast-only; not SHOW / not SHIPPED. Does not move Gate, Demo, Pilot, or Sell |
| Department schedules (HOT-DUTY-01) | Schedules (last before Settings): `/schedules` + `/hk/roster` + reception/security/engineering | SCREEN / 🟡 — WEEK_POST/WEEK_CREW; chip assign + week chrome + copy; settings collapsed; not SHOW; UAT §34b open. Does not move Gate, Demo, Pilot, or Sell |
| Management reports catalog / nightly ZIP | `/reports` workspace (Start/End + radios) + nightly pack + cubes (HOT-RPT W1–W3); one layout for screen/PDF/Excel with hotel letterhead (`/settings/policies#letterhead`; address/phone/email/website/logo lock when Sync orgProfile present — CP-ORG-PROFILE-01). VAT reports print Total amount, Net amount, VAT amount. Trial balance: bold department totals, revenue codes underneath with the report-language name. **2026-12-04** Nest binary exports + `/night-audit/reports` ZIP button | SCREEN / 🟡 (not SHOW — no UAT / Demo-TE) |
| Revenue codes + day document (HOT-REV-01) | `/settings/master-data` (manual charge/pay flags) + `/settings/integration?view=gl`; F&B `/admin/settings` warehouse | SCREEN / 🟡 (out of Hotel SHOW rollup — SatAdmin flags; one-shot remap scripts removed; not SHIPPED; hub refuses blank pending `revenueCode`) |
| e-qaimə day close (FIN-EQAIME-DAY-01) | `/night-audit` gap list and check-day stop when the finance checkbox is on | SCREEN / 🟡 — API, not SHOW. Rule off by default. Does not move Hotel Gate, UI ✅, Demo ✅, or Sell |
| Mutation audit (HOT-AUD-01) | `/admin/audit` + `GET /api/admin/audit` (CatalogField incl. CashShift/BusinessDay; reports grant) + reservation stay journal | SCREEN / 🟡 — Layer A + Wave B CashShift/DAY_CLOSE + Wave E compound index (2026-10-29); UAT open — not SHOW / not SHIPPED; hash-chain deferred. Does not move Gate, UI ✅, Demo ✅, Pilot, or Sell |

Demo/TE ✅ via `reports/hotel-demo-te-signoff.md` (live walkthrough). Pilot lab still requires UAT-SMOKE §27 artifact.  
HOT-CO-04 unused-nights refund is **SHIPPED** (OpsUI) — out of Hotel SHOW rollup only if Demo-TE not refreshed; does not claim GA.


---

## Pilot / field

| Item | Status | Evidence |
|------|--------|----------|
| Lab RT (UAT-SMOKE) | [ ] | `era-hotel-pms/doc/UAT-SMOKE.md` (§27 P5 + FO chain) |
| Field checklist | [ ] | — |
| Partner / customer sign-off | [ ] | — |

---

## Sell / show rules

- Edition column copies `docs/editions/hotel.yaml`.
- Sell text must not contradict the worst layer above (Pilot lab/field still open → not GA).
- Forbidden: «ready» / «GA» while Pilot field open.
- Allowed show language: «FO + City Ledger MVP showable — guest→payer MOVE_PAYER_CL + unsettled departures ops (UI/Demo green; pilot open)» — not certified / not GA. Unsettled screen is SCREEN until Demo/TE refresh.
- Forbidden: «SHARED hotel SaaS pool» / «automated on-prem migrate» — not this edition ([deployment-topology.md](../adr/deployment-topology.md)). Nafta already runs SHARED; AC-HOT-TENANT stays 🟡 out of BE rollup until field two-org UAT.
