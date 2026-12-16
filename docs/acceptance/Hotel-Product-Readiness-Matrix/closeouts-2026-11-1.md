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

