**Closeout (2026-11-06 passport MRZ):** HOT-MRZ-01 is API. The scanner is a modal on the guest card and the stay guest row, platform super-admin only. AC-HOT-MRZ stays 🟡 (parser negative in `__tests__/mrz-parse.spec.ts`; UAT-SMOKE §2 3a open). Shared passport with a different name attaches that card and does not overwrite names. `GuestDocument.mrzNameField` stores the raw ICAO name; match order is raw MRZ → passport → exact name → translit/typo/metaphone (confirm-only). Catalog `hotel_passport_scan` is 19 AZN and is not entitled. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched. HOT-GST-01 stays API (dedup name fold + similar-name / metaphone groups stay confirm-only).


**Closeout (2026-11-09 MRZ crop fix):** HOT-MRZ-01 stays API / SCREEN (not SHOW). Crop selection no longer collapses to a point (pointer window listeners for mouse+touch; img not draggable; Read requires ≥8px + image load; file replace/close revokes blob; `mrz-crop-rect` suite). AC-HOT-MRZ stays 🟡 (UAT-SMOKE §2 3a still open). Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.


**Closeout (2026-11-10 MRZ PDF + skew):** HOT-MRZ-01 stays API / SCREEN (not SHOW). Scanner accepts photo or PDF (first page via pdfjs); crop has skew angle −45…+45 and samples a rotated region before OCR. Second-pass: Docker builder/dev copy `pdf.worker.min.mjs` (deps `--ignore-scripts`); unsupported file types and image decode errors toast and clear. AC-HOT-MRZ stays 🟡 (UAT-SMOKE §2 3a still open). Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.


**Closeout (2026-11-06 duty UX deepen):** HOT-DUTY-01 stays SCREEN/API (chip assign, week chrome, copy week, axes settings) — **not SHOW**. AC-HOT-DUTY 🟡. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. `hotel.yaml` untouched. Second-pass: copy replace guard + skip retired axes on copy + ops subtitles — no Gate/Demo/Pilot/Sell flip.


**Closeout (2026-11-10 schedules IA):** Schedules section moved last before Settings; HK roster only there; P2002-safe binding/axes/week seed; board settings collapsed; sidebar best-href for `/hk/roster`. HOT-DUTY-01 stays SCREEN/API — **not SHOW**. AC-HOT-DUTY 🟡. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. `hotel.yaml` untouched. Second-pass: kit `sectionOwnsBestHref` + week create race — no Gate/Demo/Pilot/Sell flip.


**Closeout (2026-11-04 deposit / surplus / party money):** Folio tab takes a deposit for one guest. Checkout surplus is return change or carry to another stay. Party save refuses a guest who still has a payment or a HELD deposit; transfer of that money is on the same folio form. Planned paid procedures are on the folio tab. HOT-CASH-03 stays API. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.


**Closeout (2026-11-04 folio chrome):** The reservation folio tab no longer shows the ERA Finance boundary banner. Deep links stay on invoice report, agency ledger, company ledger, unsettled departures, and stock. Gate ✅ / BE ✅ / UI ✅ / Demo ✅ / Pilot [ ] / Edition `mvp` / Sell unchanged. Sprint-Index and `hotel.yaml` untouched.

