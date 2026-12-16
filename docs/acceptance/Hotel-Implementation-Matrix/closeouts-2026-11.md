**Closeout (2026-11-28 HOT-PKG-05 second-pass):** **AC-HOT-PKG-CATALOG 🟡** still out of Scaffold BE rollup (UAT open). Compose/quote/check-in use catalog codes (`isMedicalGuestPackageCode`); sole MEDICAL auto-stamp; FO min/max nights; agency write clears `medicalPackageCode`. No Scaffold ✅ / Pilot / SHIPPED. `hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-11-27 sanatorium catalog / door filter / pricing hub):** **AC-HOT-PKG-CATALOG 🟡** out of Scaffold BE rollup (UAT open). HOT-PKG-05 API. Hotel `HotelSellablePackage` + `hotel_medical_sanatorium` gate; FO from catalog; agency-name SKU retired; Room no. = Given\|\|Room type; Infotur missing-grid explicit; pricing hub flags (yield default off). No Scaffold ✅ / Pilot. `hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-11-26 Baku stay nights):** No new Scaffold ✅. Night count is the Baku date difference. AC rows stay as they are. `hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-11-26 Nest query URL):** No new Scaffold ✅. Handlers that read `requestUrl` define it. AC rows stay as they are. Not on the droplet until the next hotel image. `hotel.yaml` untouched. `era-readiness-matrix` N/A.


**Closeout (2026-11-15 Opera inventory + Avl matrix + second-pass):** No new Scaffold ✅. HOT-FO-01/02 SHIPPED deepen. AC-HOT-FO stays ✅ and is not reopened. Unassigned burns charged type only; assigned burns door type; matrix Avl = base−inventory (negative into overbook) + Sold/Phys; one-pass load; `oversellReasonAfterAdd` allows `used === cap`. Second-pass: ADR sellable ≠ matrix Avl; `noSellableInventory` trio; Sold≠Phys upgrade in `__tests__/stay-slice-align.spec.ts`. Unit: `__tests__/inventory-caps.spec.ts`, `__tests__/stay-slice-align.spec.ts`. ADR hotel-fo-screen-chain. Gate/Pilot unchanged. `hotel.yaml` untouched. Needs hotel image. `era-readiness-matrix` N/A.


**Closeout (2026-11-14 FO list/Status Giriş·Çıxış = business stamps):** No new Scaffold ✅. HOT-UI-01 SHIPPED deepen. AC-HOT-FO stays ✅ and is not reopened. Grid API exposes `checkInBusinessDate`/`checkOutBusinessDate`; list columns + sort, `/fo/in-house`, and FO Status `toRow` prefer stamps when present else planned. Unit: `__tests__/list-reservations-grid-pagination.spec.ts`, `__tests__/fo-status-dashboard.spec.ts`. ADR hotel-fo-business-day-checkin-out (UI columns). Gate/Pilot unchanged. `hotel.yaml` untouched. Needs hotel image. `era-readiness-matrix` N/A.


**Closeout (2026-11-14 FO business-day CI/CO stamps + second-pass):** No new Scaffold ✅. HOT-UI-01 / HOT-NA-01 stay SHIPPED deepen. AC-HOT-FO stays ✅ and is not reopened. List realizedArrivals = IN_HOUSE\|CHECKED_OUT (aligned with FO Status). FO Status / reservation-times defaults = open business day. Unit: `__tests__/reservation-queue.spec.ts`, `__tests__/fo-status-dashboard.spec.ts`, `__tests__/reservation-times-query.spec.ts`. ADR hotel-fo-business-day-checkin-out. Gate/Pilot unchanged. `hotel.yaml` untouched. Needs migration `20261114140000_stay_business_day_stamps` with the hotel image that writes stamps. `era-readiness-matrix` N/A.


**Closeout (2026-11-09 sanatorium admit before check-in):** No new Scaffold ✅. HOT-FO-07 stays API. AC-HOT-FO stays ✅ and is not reopened. No new negative suite. Confirm dialogs for admit/undo and for removing a guest. The Guests menu item and `POST …/clinic-admit` open only on the Baku arrival day, while the stay is still OPTION/CONFIRMED, and only for a guest with a medical package. Missing sex, birth date, nationality, phone, or document returns the same field list as check-in under a sanatorium-admit refusal and does not change stay status. An early date answers `CLINIC_ADMIT_EARLY`. Gate/Pilot unchanged. `hotel.yaml` untouched. Needs migration `20261109160000_clinic_admitted_at`.

**Guest phone polish (2026-11-07):** kit `normalizePersonPhone` + guest card / contacts / POST+PATCH save + dedup PHONE digits. Negatives in `packages/satellite-kit` `normalize-person-phone.test.ts` (conflict / needs_region / invalid). **AC-HOT-GST-PHONE 🟡** out of Scaffold BE rollup — no UAT, no Scaffold ✅. HOT-GST-01 stays API. Does not reopen AC-HOT-MDM ✅.

**Night-audit enqueue (2026-10-31):** orchestrator queue id no longer rejects `hotel-na:YYYY-MM-DD`. Not a new AC row and not Scaffold ✅. HOT-NA-01 stays SHIPPED. Does not change the BE rollup.


**Closeout (2026-11-11 transfer+tour stay lifecycle + second-pass):** AC-HOT-XFER / AC-HOT-TOUR stay Scaffold ✅ out of BE rollup. Negatives in `stay-mobility-sync.spec.ts` (`TRANSFER_DATE_PENDING`, `TRANSFER_OUT_PENDING`, cancel sync, RESERVED cut). Second-pass: checkout OUT UI only when early; stay-open `RESERVATIONS_READ`|`TRANSFERS_WRITE`. Does **not** reopen Scaffold ✅; Pilot-ready `[ ]`. Gate/edition/`hotel.yaml` unchanged. `READINESS_MATRIX` N/A.


**Closeout (2026-11-11 guest app cycles 2–3):** AC-HOT-GUEST-APP 🟡 out of Scaffold BE rollup. HOT-GUEST-APP-01/02 API/SCREEN. Desk link + offline trip pack + questionnaire + live MRZ frame. Field guest phone → Scaffold max 🟡. Does not reopen AC-HOT-FO / AC-HOT-MDM. Gate/Pilot/edition unchanged. `hotel.yaml` untouched. `READINESS_MATRIX` N/A. Not Scaffold ✅. Not SHIPPED.


**Closeout (2026-11-11 guest app cycles 4–10 + second-pass):** AC-HOT-GUEST-APP-REQ 🟡 out of Scaffold BE rollup. HOT-GUEST-APP-03…08 API/SCREEN. Booking request, stay orders (Guests Ops confirm/complete + `KIND_DISABLED`), Care S2S proxy, family grant (phone link + desk confirm), phone OTP STUB, folio view. Field guest → Scaffold max 🟡. Gate/Pilot/edition/`hotel.yaml` untouched. `READINESS_MATRIX` N/A. Not Scaffold ✅. Not SHIPPED.


**Closeout (2026-11-11 guest app harden waves B–J):** AC-HOT-GUEST-APP-HARDEN 🟡 out of Scaffold BE rollup. HOT-GUEST-APP-01…10 deepen API/SCREEN. Care clinic harden + offline + alarm/bio + bell + folio/board + notify adapters + MRZ/EAS + UAT template. Field guest → Scaffold max 🟡. Gate/Pilot/edition/`hotel.yaml` untouched. Not Scaffold ✅. Not SHIPPED.


**Closeout (2026-11-11 guest app product polish):** Phone UI shell split (`screens/` + chrome/theme/ui). Trip-phase Today, auth block, Care/Trip/Bell/Hotel lists, product i18n. HOT-GUEST-APP-01…10 stay API/SCREEN; AC-HOT-GUEST-APP / REQ / HARDEN stay 🟡. Field guest → Scaffold max 🟡. Gate/Pilot/edition/`hotel.yaml` untouched. Not Scaffold ✅. Not SHIPPED.


**Closeout (2026-11-13 guest exchange on the hotel image):** Nest `guest-app-routes` imports `runWithSatelliteTenant` from `@era/satellite-kit`. The image front rewrites an internal `Location` to the public host. `apps/guest-app` overlay chrome is not in this image. HOT-GUEST-APP-01/09 stay API/SCREEN; AC-HOT-GUEST-APP* stay 🟡. No new negative path. Gate/Pilot/edition/`hotel.yaml` untouched. Not Scaffold ✅. Not SHIPPED. Image `dev-8ebca44`.


**Closeout (2026-11-13 guest stay surface):** Phone Today shows stay, board, folio lines, and open transfers. Trip lists room orders plus guest laundry and tour seats on `GET/POST /api/guest-app/laundry|tours|transfers` (hotel services, guest session, own reservation only). HOT-GUEST-APP-01/04/10 deepen API/SCREEN. AC-HOT-GUEST-APP* stay 🟡. Not Scaffold ✅. Not SHIPPED. Staff laundry and tour routes unchanged.

**Legend:** Scaffold ✅ / 🟡 / `[ ]` · Pilot-ready `[x]` / `[ ]` / ⏸  
**Scaffold ✅** only with PRD wording + negative path + no Critical residual + not field-intent.

**BE deepen (2026-08-04):** Negative-path suites landed — `__tests__/p5-fo-money-negative.spec.ts`, `fo-gates-negative.spec.ts`, `mdm-negative.spec.ts`, `hk-status-negative.spec.ts`. A settlement line with method DEPOSIT is refused (`DEPOSIT_INTAKE_CLOSED`). Old HELD rows move once onto a blue room payment. That does not add a Scaffold ✅ and does not change AC-HOT-CASH, which stays ✅ on the existing negative path. Pilot-ready stays open.

**CL closeout (2026-10-27):** `transfer-guest-to-payer.spec.ts` covers `NO_PAYER_ON_STAY` / company-prefer / agency fallback. Second-pass: shell Front Cash CL nav, unsettled Folio card, undo keeps settlement when AR remains. AC-HOT-CASH Scaffold ✅ unchanged (negatives present). Pilot-ready still `[ ]`.

**CL ledger audit (2026-10-28):** Code review of `/front-cash/agency-ledger` + `/front-cash/company-ledger` — statement/opening from AGENCY/COMPANY folios (full history); guest-pocket stays excluded until routing/MOVE_PAYER; settle POST 409 Finance-only. HOT-CL-06 back on COVERAGE. **No new negatives required** — existing `front-cash-b2b-folios` + p5/transfer suites cover split + CL gate. AC-HOT-CASH Scaffold ✅ / Pilot-ready `[ ]` unchanged.

**Agency commission payable (2026-10-29):** ADR hotel-agency-commission-payable; `AgencyCommissionLine`/`Batch`; hub `/distribution/agency-commission`; Finance snapshot + CP card + purchase `hotelCommissionBatchId` + offset. Negatives: `__tests__/agency-commission.spec.ts` (GROSS/NET/split). Submit fails closed on event error. **AC-HOT-AG-COMM 🟡** out of Scaffold BE rollup (UAT §27c open). Does **not** reopen AC-HOT-CASH ✅; Pilot-ready still `[ ]`.

**Overbook caps (2026-10-31):** Sellable nights use `baseQuota` plus a per-type allowance and one house allowance, both default 0. Stop-sell still zeros the night. `__tests__/inventory-caps.spec.ts` plus the Avl=0 case in `fo-gates-negative.spec.ts`. A per-date allowance is not in this edition. Does **not** reopen AC-HOT-FO Scaffold ✅; Pilot-ready still `[ ]`.

**CashShift ensure (2026-10-28):** Folio CASH/CARD, deposit payout, and settlement pending/basket share `ensureOpenCashShift` (unit `__tests__/cash-shift-ensure.spec.ts`). Second-pass: NA status + front-cash journal read via `findOpenCashShift`; module-map basket/pay + `/api/cash/shifts`. Does not reopen AC-HOT-CASH Scaffold ✅; Pilot-ready still `[ ]`.

**NA stop refs (2026-10-28):** Preview `refs` + `/night-audit` Open reservation on folio/price/due/arrival stops; run errors include reservation id. **No new AC row** — HOT-NA-01/02 COVERAGE SHIPPED deepen. Does **not** reopen AC-HOT-CASH Scaffold ✅; Pilot-ready still `[ ]`.

**Pending revenueCode (2026-10-28):** Hub `createPendingCharge` + Zod refuse non-zero amount without `revenueCode`; idempotent retry may heal a blank row; clinic walk-in/extras + F&B defer resolve codes; NA fails early with `sourceSystem:sourceRef` (no invented `UNKNOWN`). HOT-CASH-02 / HOT-NA-01 SHIPPED deepen; AC-HOT-REV stays 🟡 out of rollup. Does **not** reopen AC-HOT-CASH Scaffold ✅; Pilot-ready still `[ ]`.

