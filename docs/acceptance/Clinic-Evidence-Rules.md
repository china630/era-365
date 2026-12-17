# Clinic — Evidence Rules

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md)

## What counts as proof

| Claim | Minimum proof |
|-------|----------------|
| `gate[x]` | Stage-gate script exit 0 + `reports/clinic-stage-*-signoff.md` |
| Scaffold ✅ | Test/golden covering AC **including negative path** — see `__tests__/cli-*-negative.spec.ts` |
| Scaffold 🟡 | Partial proof / stub with explicit mode / open residual |
| Pilot lab `[x]` | UAT-SMOKE lab RT signed + linked artifact |
| Pilot field `[x]` | Field / customer evidence (not synthetic alone) |
| Edition `ga` | `pilot_ready: true` + Pilot field; yaml is SSOT |
| COVERAGE SHIPPED | Doc + API + actor UI + UAT UI path (see era-coverage-definition) |
| CLI-19 Layer A honesty | Viewer SHIPPED at `/admin/audit` + `GET /api/admin/audit`; fail-closed CI + Wave B cashier SETTLE/VOID + ClinicShift + Wave E compound `(organizationId, createdAt)` landed; dedicated `HTTP_MUTATION` filter UAT still open — does not unship CLI-19; Wave E index alone ≠ Scaffold ✅ AC |

## Negative-path suites (Green Scaffold BE wave 5)

| AC | Spec | UAT deny |
|----|------|----------|
| AC-CLI-OPS | `era-clinic/__tests__/cli-ops-negative.spec.ts` | UAT-SMOKE § Deny (CLI-26 matrix reception check-in deepen stays under existing suite + UAT §3–4; no Scaffold reopen) |
| AC-CLI-PT | `era-clinic/__tests__/cli-pt-negative.spec.ts` | UAT-SMOKE § Deny |
| AC-CLI-MD | `era-clinic/__tests__/cli-md-negative.spec.ts` | UAT-SMOKE § Deny |
| AC-CLI-SAN | `era-clinic/__tests__/cli-san-negative.spec.ts` + `__tests__/icd10-catalog.spec.ts` | UAT-SMOKE § Deny / ICD |
| AC-CLI-LAB | `era-clinic/__tests__/cli-lab-negative.spec.ts` | UAT-SMOKE § Deny (ops; not HL7) |
| AC-CLI-PRINT | `era-clinic/__tests__/cli-print-negative.spec.ts` | UAT-SMOKE § Deny |
| AC-CLI-CAP | `era-clinic/__tests__/cli-cap-negative.spec.ts` + `__tests__/capacity-thresholds.spec.ts` (incl. riskDriver / block-without-criticalEq) | UAT-SMOKE § Deny (guest-eq mode off default; SatAdmin thresholds) |
| AC-CLI-CASH | `era-clinic/__tests__/cli-cash-negative.spec.ts` | UAT-SMOKE § Deny (settle; not live KKM) |

AC-CLI-TENANT stays out of BE rollup (schema+filter only). HL7 CLI-23 + fiscal CLI-24 = External residual.

AC-CLI-EPISODE (CLI-55) negatives: `__tests__/cli-episode-negative.spec.ts` + `__tests__/cli-episode-gates.spec.ts` (anamnesis / walk-in close / CLOSED read-only). Field UAT still open → AC stays 🟡.

AC-CLI-WALKIN-PARTY (CLI-61): unit `__tests__/walk-in-party.spec.ts` (placeholders/status). **2026-11-26** Nest guard deny must not surface as `"Http Exception"` (`fail()` rethrow + `cli-ops-negative` HttpException preserve). UI path UAT-SMOKE §11a open → AC stays 🟡; not Scaffold ✅.

AC-CLI-OPEN-ATTEND (CLI-62): unit `__tests__/open-attendance.spec.ts` (mode/quota/window helpers + `orderCountsForWallClockRest`) + `procedure-slot-scan` OPEN restGap / compat. Code also refuses matrix DnD of unseated OPEN, plan reschedule for OPEN, and SAME_DAY check-in without a cabin; 2026-10-30 OPEN unpaid extras day-bucket pin + Pay/settlement keeps pin. 2026-11-02 picker: different codes share a day, same code next working day, package block cap kept, extra past stay not stored; OPEN unseated day-anchor excluded from FIXED restGap / overlap / compatibility — still **no field negative path**. 2026-11-06 resource matrix draws that queue as morning/afternoon cabin bands (`summarizeOpenAttendanceBands`). 2026-11-07 the band type is larger and only the first cabin shows the full counts. UI path UAT-SMOKE §11b open → AC stays 🟡; not Scaffold ✅.

AC-CLI-ASSIGN (CLI-57): **2026-12-17** paid-extra preflight matches the card live-seat remainder (OPEN `SCHEDULED` fills the pool → paid extra is allowed; a real remainder is `409 QUOTA_REMAINING` with `quotaLines`, name, and remaining). Pinned `entitlementSnapshot` members win over the live template. `XFER-{from}--{sku}` blocks a paid extra. `POST …/package-assign/commit` returns `packageAssignErrorBody`. Units `__tests__/extras-assign-quota.spec.ts`, `__tests__/package-quota-remaining.spec.ts`, `__tests__/diagnostics-extras-quota.spec.ts`, `__tests__/package-assign-commit-quota.spec.ts`, `__tests__/package-assign-commit-order.spec.ts`. Billing burn unchanged. Still **no field negative path** → AC stays 🟡; not Scaffold ✅. AC-CLI-ASSIGN (CLI-57): **2026-12-16** assign v3 window is super-admin only; reschedule options come from `legalMoveTargets` (`__tests__/package-assign-v3-plan.spec.ts` rest day is not offered). AC-CLI-ASSIGN (CLI-57): **2026-12-16** assign v3 plan — `__tests__/package-assign-v3-plan.spec.ts` (3+1 does not seat four baths; move, click, and paid-on-rest refuse; full day is a miss, not a paid seat; minus peels unpaid paid first; replacement uses its own zone) and `__tests__/package-assign-v3.service.spec.ts` (preview writes nothing; commit creates no contraindication; the board returns the org catalog, block day cap, price, and clinic windows). AC-CLI-ASSIGN (CLI-57): **2026-12-16** session parameter edit — `__tests__/session-param-change.spec.ts` and `__tests__/session-param-change.service.spec.ts` (short reason, rotation and bath mode keep the old parameters, contraindicated new zone writes nothing and does not move the seat; transfer still creates no contraindication). AC-CLI-ASSIGN (CLI-57): **2026-12-16** paid placement settings are storage only — `__tests__/paid-placement-settings.spec.ts` (unknown mode is `AUTO`; migration is additive; the current planner does not read the columns). AC-CLI-ASSIGN (CLI-57): **2026-12-16** quota recalc keeps transferred units off the source — `__tests__/program-quota.spec.ts` (transfer 10 then recalc stays 2; transfer then return; used above the remainder; envelope max 12) and Postgres `package-assign-integrity.integration.spec.ts` (knot 12, transfer 10, recalc, transfer 3 is `INSUFFICIENT_UNUSED`, transfer 2 allowed). Still **no field negative path** → AC stays 🟡; not Scaffold ✅. AC-CLI-ASSIGN (CLI-57): **2026-12-15** quota transfer writes no contraindication — `__tests__/transfer-no-contraindication.spec.ts` and the integrity integration spec (parallel transfers: quota kept, zero `PatientContraindication` rows). AC-CLI-ASSIGN (CLI-57): **2026-12-16** substitute daily cap spends the replaced block — `__tests__/daily-package-cap.spec.ts` (bug 609: lymph drainage and ozone from paraffin both use `PARAFFIN`; a paraffin seat fills that cap; the substitute's own block stays open) and `__tests__/procedure-slot-scan.spec.ts` (bug 609 `day_full` on the replaced block; bug 501 that refusal is `day_full`, not `same_day`, when the seated code is the predecessor). Still **no field negative path** → AC stays 🟡; not Scaffold ✅. AC-CLI-ASSIGN (CLI-57): **2026-12-14** substitute daily cap (superseded the same day-rule by 2026-12-16) — `__tests__/daily-package-cap.spec.ts` (same SKU is `same_day`; snapshot membership; paid extra has no block cap) + `__tests__/procedure-slot-scan.spec.ts` (paraffin → limfodrenaj + ozonterapiya) + `__tests__/open-attendance.spec.ts` (OPEN pin). Still **no field negative path** → AC stays 🟡; not Scaffold ✅. **2026-12-14** Postgres `src/__tests__/integration/package-assign-integrity.integration.spec.ts` (paid-extra storno on stay shorten, foreign `deletePendingExtra` 404, card remaining = billing for NO_SHOW on and off, yesterday start completes with quota/consumables/`completedBy`, GET writes nothing, parallel bath transfer keeps both units, rejected extras take no receipt number) + **2026-12-15 hotfix** unit `package-quota-remaining` (card remaining = live seats = Save check; OPEN SCHEDULED unmarked counted, CANCELLED not) + unit `package-quota-remaining` (`packageQuotaStatusSets`). Still **no field negative path** → AC stays 🟡; not Scaffold ✅. unit `__tests__/cli57-package-assign.spec.ts` + `__tests__/package-assign-redispatch.spec.ts` (line-order attach) + `__tests__/package-assign-save-lines.spec.ts` (`packageAssignDraftAfterCommit` keeps cuts when commit fails). Postgres negatives: `src/__tests__/integration/package-assign-atomic.integration.spec.ts` (visit/lab fault rolls back lines, retry has no duplicate, two commits do not oversell quota, GET during save does not delete rows, unplaced is not stored, masseur miss keeps the old slot, extras fault rolls back both pay routes, lab delete is by order id, adjust does not overwrite CHECKED_IN, NO_SHOW follows `noShowBurnsQuota`, replace is one transaction). Still **no field negative path**. 2026-10-30 Saxla same-block redispatch + modal № + Pay keeps OPEN pin — still **no field negative path**. 2026-11-01 diagnostics lane parity (assignedStudies lock, accordion, Ödəniləcək) / Extra tickets labs+visits / package amountNet 0 / hidden study burns via `studyBalances`; 2026-11-02 package quota scales off Diaqnostika, procedure menu `PROCEDURE_ORDER` in API and modal, modality folders, day-end/checkout/walk-in close cancel unpaid labs and visits; pinned bath day walks `day_full`/`same_day`/`no_staff`/`closed` (`__tests__/procedure-slot-scan.spec.ts`); later Save and masseur reseat `saxlaRepeatClock` (null `startHour` does not reset the hour) (`__tests__/clinic-day-next-working.spec.ts`); `seatMiss` — still **no field negative path**; prior bath pin afternoon → next-day morning+afternoon + package_assign audit `startOn`/`startHour`; auto LAB analyses+diagnostics `packageStamp` + `healUnstampedPackageAutoLabs` (assign GET + day-1 linkExisting; remaining-quota unit) (`__tests__/package-auto-apply.spec.ts`); **2026-11-20** pin day-invariant abort + unpinned attempt cap / `deadlineMs` / `hitAttemptCap` busy toast (`procedure-slot-scan.spec.ts` + `package-assign-miss-reason.spec.ts`) — still **no field negative path** → AC stays 🟡; not Scaffold ✅. **2026-12-15** ambulatory walk-in without ProgramInstance: snapshot `staySeatMax` counts days to `plannedEndsOn` (both no-program returns, `__tests__/walkin-no-program-stay-seat.spec.ts`; no plannedEndsOn or a past one stays 0) — still **no field negative path** → AC stays 🟡; not Scaffold ✅.
AC-CLI-LAB paid-diagnostics money: `__tests__/diagnostics-package-money.spec.ts` + heal/pending filters; auto LAB stamp/heal unit in `package-auto-apply.spec.ts` (labs without a doctor, no duplicate on the next pass); course create calls that apply (`cli-san-negative.spec.ts`); ops Scaffold ✅ unchanged; list lanes `__tests__/lab-order-lane.spec.ts` (2026-11-04: unlinked ECG/US/endoscopy off analyses; open duplicate blocked per patient (an older open order wins over a newer completed one) in `lab-order-conflict` + `lab-order-cancel.spec.ts`; `repairOpenLabDuplicates` cancels every extra open row of the same code, linked or not; not run — no local clinic DB); home day-summary uses the same two lanes; field diagnostics UX UAT still open. **2026-12-02** reception nurse-sheets board (+ second-pass home cabin on print / printable-only select): `__tests__/nurse-sheets-day.spec.ts` (ids parse only) + UAT-SMOKE «Reception nurse day sheets» (UI open) — does **not** reopen Scaffold.

AC-CLI-ASSIGN-LEDGER (CLI-64): unit `__tests__/patient-assignment-ledger.spec.ts` (amount/completion helpers; stale lab room 711 shows episode 511 and filter 511 keeps the row; visit with no episode falls back to the visit door). UI path UAT-SMOKE «Patient assignment ledger (CLI-64)» open → AC stays 🟡; not Scaffold ✅.

## Forbidden as sole proof

- Chat assertion without artifact
- Green stage-gate alone → Scaffold ✅
- MODULES_CATALOG DONE → sell/show ✅
- Soft partner-GA prose while yaml = `mvp`

## Artifact naming

```
reports/clinic-stage-<wave>.log
reports/clinic-stage-<wave>-signoff.md
reports/clinic-pilot-lab-signoff.md
```

UAT source: `era-clinic/doc/UAT-SMOKE.md`
