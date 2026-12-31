**Closeout (2026-12-31 PR #287 fiscal queue tenant):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Rollup **🟡** (Pilot open). HEADLESS fiscal pool isolation only. AC-HOT-TENANT 🟡. `hotel.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-28 stay-slice coalesce / plan overdue):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. HOT-FO-04 stays API / SCREEN. No new screen. Same-door stay-slice align in one pass after CHECK_IN_EARLY; room-plan overdue reads header checkout on slice bars. AC-HOT-AMEND stays 🟡 (UAT §35 open) and is not reopened. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.


**Closeout (2026-12-16 e-reg queue poll):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. `/migration` tabs and `/settings/migration` deadline stay SCREEN and **out of the FO SHOW rollup** (no signed UAT). OpsUI Y on the desk. SatAdmin Y on poll interval and the 15-day filing clock. OrgOwner and SuperAdmin —. AC-HOT-EREG stays 🟡 and out of the Scaffold BE rollup, so BE ✅ is not reopened and is not darkened. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` stays `mvp` and `pilot_ready: false`. Sell claim unchanged. `era-readiness-matrix` N/A.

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


**Closeout (2026-12-13 MRZ guest card):** Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot lab [ ] / Pilot field [ ] / Edition `mvp` / Sell unchanged. HOT-MRZ-01 stays API/SCREEN, not SHOW. HOT-GST-01 stays API/SCREEN. No new screen. An AZ ID serial is not a FIN and is not written to `passportNo`. A scan upserts one document per number. ICAO `D` maps to `DE`. Check digits run before a guest match. A failed check needs an explicit confirm. An empty patronymic leaves `fullName`. Gender is checked before MDM. Clearing `Guest.phone` clears phone contacts. AC-HOT-MRZ and AC-HOT-GST-PHONE stay 🟡 and are not reopened, so BE ✅ is not darkened. Rollup stays 🟡 because Pilot lab and Pilot field are the worst open layers. `hotel.yaml` untouched (`mvp`, `pilot_ready: false`; sell claim unchanged). `era-readiness-matrix` N/A.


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

