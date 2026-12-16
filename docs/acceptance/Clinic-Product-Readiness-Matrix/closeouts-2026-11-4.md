**Closeout (2026-11-07 per-block dynamic quotas):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Per-block `blockQuotaMode` DAILY_RATE (ceil fractional rate) \| WEEKLY \| PER_STAY; no KNOTS mode; FIXED knot grid and DAILY_RATE rates (2026-12-12: both modes stay supported; convert is a separate dialog, not a second editor on the FIXED form). CLI-51 stays SCREEN. AC-CLI-SAN-QUOTA stays 🟡. No Demo/Pilot/edition lift. `clinic.yaml` untouched (`pilot_ready: false`). Needs migrate + image deploy + ops publish-daily with agreed rates.


**Closeout (2026-11-05 infection card note + diagnostics row):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Same lab print and the same diagnostics modal. The note and the row order wait for the image. No Demo or Pilot lift. `clinic.yaml` untouched.


**Closeout (2026-11-05 extra tickets keep today's paid rows):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. The default extra-tickets desk still lists unpaid rows and also keeps procedures, labs, and visits scheduled today that are already paid, with the hotel in-house amber row. Pay and cancel stay on unpaid due and overdue rows. A mixed patient total is the unpaid sum; an all-paid group total is those amber rows. Columns are Appointment and Payment. No new screen. No Demo or Pilot lift. `clinic.yaml` untouched.


**Closeout (2026-11-05 package biochem own blank):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. The own-blank control is the existing course list, not a new screen. The 30-day window is on the clinic droplet. The list shows it after the image deploy. No Demo or Pilot lift. `clinic.yaml` untouched.


**Closeout (2026-11-05 auto block members):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Auto package labs and visits book catalog members, not the quota key. Open courses on the clinic droplet were repaired; the clinic image still has the old resolver until deploy. No new screen. No Demo or Pilot lift. `clinic.yaml` untouched.


**Closeout (2026-11-05 package-only catalog map):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Guest card keeps the package-only flag; lab picker and walk-in hide those rows. Live image still shows the four biochem panels until this map ships. `clinic.yaml` untouched. No Demo or Pilot lift.


**Closeout (2026-11-05 droplet package-only biochem):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. The four biochem panels are package-only in the DB. The running guest card still lists them as extras because `clinic:master-72341e9` has no `packageOnly` filter. `clinic.yaml` untouched. No Demo or Pilot lift.


**Closeout (2026-11-05 blank Tarix + serology options):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index notes the single issue date. Serology options are on the clinic droplet DB; the single Tarix line waits for the image. `clinic.yaml` untouched. No Demo or Pilot lift.


**Closeout (2026-11-05 paid lab on episode open):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `clinic.yaml` untouched. The contour checkbox is removed from procedure and lab cards and no longer zeros an extra. A lab panel checkbox `autoPaidOnOpen` creates one priced order when the episode opens; the lab sees it before pay; the guest blank waits for payment; a package or finished order of the same code does not block the paid one; a missing price is a line on the episode and does not block the open; day-end and checkout leave that order until it is paid or cancelled. No new screen. No Demo or Pilot lift.


**Closeout (2026-11-05 diagnostic catalog active / package-only / categories):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Existing catalog screens deepen. An inactive category leaves pickers and keeps order titles. Does not lift Demo or Pilot.


**Closeout (2026-11-05 own lab blank, second pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `clinic.yaml` untouched. Assign refuses a lab the fresh blank already covers, and saving the blank drops an uncollected order. No Demo or Pilot lift.


**Closeout (2026-11-05 own lab blank):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `clinic.yaml` untouched. A catalog day count shows a checkbox and blank date on that intake row only. A fresh blank skips the in-house order. Nafta data sets 30 days on `LAB-INFECT`. No Demo or Pilot lift.


**Closeout (2026-11-05 droplet route axes):** Migration `20261105010000_service_route_axes` is on the clinic droplet. Procedure categories 75 PHYSIO / 10 BATH / 4 PARAFFIN. Menu surfaces 110 LAB / 86 DIAGNOSTIC / 14 VISIT match modality kind. Three BATH rows are name collisions (`SVC-NAFTALAN-APLIKASIYA`, `SVC-NAFTALAN-APLIKASIYA-KISI`, `SVC-ULTRAFONOFOREZ-YAG`) and stay for a card edit. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `clinic.yaml` untouched.


**Closeout (2026-11-05 settings chips + service route axes):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `clinic.yaml` untouched. Settings are the same keys, grouped into chips. Package route, block category, guest/internal contour, diagnostic menu surface, and diagnostic slot are catalog fields. They do not add a screen and do not lift Demo or Pilot.


**Closeout (2026-11-05 org payment methods):** Cashier consumes orch Sync catalog (CLI-33 deepen). Catalog SoR is Platform CP-PAY-METHODS-01 API. Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `clinic.yaml` untouched.


**Closeout (2026-11-04 Nafta lab norms + second-pass):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Norm sentence + bound kind + sex/zones; catalog/lab editors; urine align + EXTERNAL/import; droplet overlay. Existing screens deepen only — not Demo/Pilot lift.


**Closeout (2026-11-04 Nafta lab blank norms wave):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Norm sentence + bound kind + sex pairs; catalog/lab editors; droplet overlay. Does not lift Demo or Pilot.


**Closeout (2026-11-04 Nafta lab blank norms):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Droplet catalog and saved lab results match the Word blanks. No new screen. Does not lift Demo or Pilot.


**Closeout (2026-11-03 extras draft + blank name):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Staging extra +/− until Saxla and printing the result-enterer name do not lift Demo or Pilot.


**Closeout (2026-11-03 yesterday start + diagnostics sheet):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Yesterday start (only with no seated procedures) and the studies list (labs plus package and payable visits) do not lift Demo or Pilot.


**Closeout (2026-11-02 print extra language + lab rooms):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Extra language is a print-branding option, not a new screen. Lab room filter does not lift Demo or Pilot.


**Closeout (2026-11-02 nurse list + lab clicks):** Gate ✅ / BE ✅ / UI 🟡 / Demo 🟡 / Pilot [ ] / Edition `mvp` / Sell unchanged. `docs/editions/clinic.yaml` unchanged. Nurse list and print are the same `/nurse` surface (not a new sell screen). Lab click and lab-tech room filter do not lift Demo or Pilot.

