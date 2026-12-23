**Closeout (2026-12-02 clinic reports R0–R6 + second-pass):** No new Scaffold ✅. AC-CLI-BONUS / AC-CLI-REV / AC-CLI-ASSIGN-LEDGER stay 🟡. Doctor-fulfillment + by-doctor diagnosis unit aggregates; revenue labels attached fail-soft on report API; diagnoses DOCTOR self-scope — unit/path only, no field negative path. Status stays SCREEN. Gate/Pilot unchanged. `clinic.yaml` untouched.

**Closeout (2026-12-16 CLI-57 bug 609):** No new Scaffold ✅. AC-CLI-ASSIGN stays 🟡. `capBlockOfQuota` returns `fromCode` for `XFER-{from}--{sku}`, so a replacement spends the replaced block's daily cap. Units: `__tests__/daily-package-cap.spec.ts`, `__tests__/procedure-slot-scan.spec.ts` (bug 609 `day_full`; bug 501 that verdict is `day_full`, not `same_day`). Per-day `days[]` from #155 is on this branch. No field negative path. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-16 course recalc super-admin):** No new Scaffold ✅. CLI-60 stays SCREEN. The card «recalculate this course» button and `POST /api/sanatorium/episodes/:id/package-apply` require a platform super-admin. Unit `course-recalc-super-admin.spec.ts` only — no field negative path. Gate/Pilot/Sell unchanged. `clinic.yaml` untouched.

**Closeout (2026-12-22 CLI-71 paid doctor visit window):** No new Scaffold ✅. AC-CLI-PAID-VISIT is 🟡 and stays **out of Scaffold BE rollup**. Settled paid `VISIT-*` opens a doctor-scoped Asia/Baku window; follow-ups with that doctor settle at 0 unless `forceNewPaid`; reverse sets `REVOKED`; unused windows expire with no refund. Units only — no field UAT. CLI-71 stays SCREEN, not SHOW. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 Omnitech fiscal queue):** No new Scaffold ✅. AC-CLI-FISCAL / CLI-24 stay STUB (field-intent). Prisma `FiscalSaleQueue` + Nest background drain + receipt completion on cashier settle; org fiscal policy via orch Sync. Proof: existing cashier fiscal metadata tests + kit queue unit tests. CLI-33 SHIPPED deepen only. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.

**Closeout (2026-12-23 Omnitech queue IN_FLIGHT):** Shared kit `tryAcquireForSend` before `driver.sale`; clinic delegate unchanged. CLI-24 STUB. Gate/Pilot/`clinic.yaml` untouched. `era-readiness-matrix` N/A.

