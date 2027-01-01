# Clinic — Acceptance System

**Canon:** [`ERA-Acceptance-Standard.md`](../products/ERA-Acceptance-Standard.md)  
**Readiness SSOT:** [`Clinic-Product-Readiness-Matrix.md`](./Clinic-Product-Readiness-Matrix.md)  
**AC / BE SSOT:** [`Clinic-Implementation-Matrix.md`](./Clinic-Implementation-Matrix.md)  
**Evidence:** [`Clinic-Evidence-Rules.md`](./Clinic-Evidence-Rules.md)  
**Index:** [`Clinic-Sprint-Index.md`](./Clinic-Sprint-Index.md)  
**Edition:** [`docs/editions/clinic.yaml`](../editions/clinic.yaml)  
**Apps:** `era-clinic`

---

## Scope

- In scope: ops clinic + sanatorium day-ops, SatAdmin catalogs, cashier settle/ops (stub fiscal), print forms, lab orders ops, Nafta pilot contours, hotel guest-care S2S (AC-CLI-GUEST-CARE 🟡, internal only, not guest UI, not sellable)
- Out of scope: live HL7 LIS vendor (CLI-23 External), real NBC fiscal / KKM (CLI-24 External), retail pharmacy / Rx reserve
- **Procedure TTK (CLI-47 API, not SHIPPED):** [clinic-procedure-consumable-ttk.md](../adr/clinic/common/clinic-procedure-consumable-ttk.md) — BOM and Finance write-off exist; UAT open. **2026-12-14** completion commits the outbox with the status change, retries on a cron, uses the hotel business day, and does not block the nurse when the hotel org is missing. Loss coefficient is on the TTK form. Completion also writes `ConsumableUsage`. Settings → money sets the delivery mode (default AUTO). Lab consumables write off at collection and diagnostic consumables write off on study completion ([clinic-service-consumables.md](../adr/clinic/common/clinic-service-consumables.md)). Visit consumables write off on visit completion and stay empty until configured. Not Pilot.
- **Episode as care course (CLI-55 SCREEN):** [clinic-episode-as-clinical-course.md](../adr/clinic/common/clinic-episode-as-clinical-course.md) — card switcher + walk-in close landed; AC-CLI-EPISODE 🟡 out of BE rollup until field UAT; not SHIPPED / not Pilot
- **Walk-in groups (CLI-61 SCREEN):** [clinic-walk-in-party.md](../adr/clinic/common/clinic-walk-in-party.md) — `/sanatorium/walk-in-parties` list + ModalShell CRUD; AC-CLI-WALKIN-PARTY 🟡 out of BE rollup; UAT §11a open; not SHIPPED / not Pilot
- **Patient assignment ledger (CLI-64 SCREEN):** [clinic-patient-assignment-ledger.md](../adr/clinic/common/clinic-patient-assignment-ledger.md) — `/reports/patient-assignments` + print; AC-CLI-ASSIGN-LEDGER 🟡 out of BE rollup; UAT open; not SHIPPED / not Pilot
- **Assign v3 window (CLI-57 SCREEN, 2026-12-20):** a red + beside the old + opens the full-screen 3-column modal for clinic staff who can open the old assign window (package balance and extra accordion, compact assigned rows, one stay table for dots and procedure-load). The board uses the org catalog, block day caps, and clinic work windows. Episode reschedule for super-admin lists only days the v3 planner accepts. AC-CLI-ASSIGN 🟡. Not SHIPPED / not Pilot.
- **Assign v3 plan (CLI-57 SCREEN, 2026-12-20):** clinic staff preview/commit with the matching assign permission. The v3 planner shares one streak across `rhythmGroup` when set, otherwise one series. Package stepper does not create paid seats. Preview writes nothing. AC-CLI-ASSIGN 🟡. Not SHIPPED / not Pilot.
- **Session parameter edit stays put (CLI-57 SCREEN, 2026-12-20):** clinic staff `v3/session-params` with `api:procedures.confirm` rewrites zones on future unstarted sessions, requires a reason of at least 7 characters, refuses a contraindicated new zone, and does not create `PatientContraindication` or move the cabin. AC-CLI-ASSIGN 🟡. Not SHIPPED / not Pilot.
- **Paid placement settings stored (CLI-57 SCREEN, 2026-12-16):** `ProcedureType.allowPaidSameDayRepeat` defaults false; `Tenant.paidPlacementMode` defaults `AUTO`. SatAdmin can edit both. The current assign modal does not read them and does not move seated sessions. AC-CLI-ASSIGN 🟡. Not SHIPPED / not Pilot.
- **Bath rhythm cohort (CLI-58 SCREEN, 2026-12-16):** hard-series 3+1 (any N+R) counts every member of `rhythmGroup`, or every member of the series when the group is empty. Weekly cap stays per series. `fillsRestDays` unchanged. Nullable `rhythm_group`, no data backfill. AC-CLI-ASSIGN 🟡. Not SHIPPED / not Pilot.
- **Package miss reasons per day (CLI-57 SCREEN, 2026-12-16, bug 501):** a session that does not seat lists every checked day with its own reason. `same_day` ignores a PROPOSED hold with no cabin. Commit audit stores `misses[]`. AC-CLI-ASSIGN 🟡. Not SHIPPED / not Pilot.
- **Package quota recalc keeps transfers (CLI-57 SCREEN, 2026-12-16):** a stay change or package recalc does not put bath/paraffin units already moved onto `XFER-` back on the source line. AC-CLI-ASSIGN 🟡. Not SHIPPED / not Pilot. No data migration.
- **Package substitute daily cap (CLI-57 SCREEN, 2026-12-16):** a bath or paraffin replacement spends the replaced block's daily cap (`capBlockOfQuota` returns `fromCode`), not the substitute SKU's own block. The doctor can see `day_full` where a replacement used to land over that limit. Quota remaining is unchanged. AC-CLI-ASSIGN 🟡. Not SHIPPED / not Pilot. The 2026-12-14 native-block rule is superseded.
- **Package assign clinical safety (CLI-57 SCREEN, 2026-12-14):** contraindications, inactive catalog, site/physio validation, error-code i18n, 40-line cap, refused past start, catalog extra price. **2026-12-15 hotfix:** an apply mode sent with fewer than two sites is ignored (normalized to `null`), not refused. **2026-12-17:** physio allowlists are the stored row union `inferPhysioTypeGate`, so a stale `physio_order_fields` cannot 400 a field the assign form rendered. AC-CLI-ASSIGN 🟡. Chief-doctor override is permission plus reason; default refusal stays. Not SHIPPED / not Pilot.
- **Paid diagnostics money/UX (CLI-12/57 SCREEN):** [clinic-paid-diagnostics-from-episode.md](../adr/clinic/lab/clinic-paid-diagnostics-from-episode.md) — package burns amountNet 0; Diagnostics modal = package lanes + modality folders; package and study fulfillment scales stay on the İcra planı chip; Extra tickets pay desk; AC-CLI-ASSIGN 🟡; UAT open; not SHIPPED / not Pilot
- **W4 landed:** unmatched WO nahiye queue + `#23` nahiye column (CLI-49). Product-Readiness remains SCREEN until UAT-SMOKE.
- **Nafta card wave (2026-08-30):** (1) check-in intake `PKG-NAFTA-INTAKE` (not WO `#33`); (2) physio S UX + rematch; (3) Baku slot clock. Still SCREEN / not Pilot-ready / not GA — droplet seed + re-Apply + UAT-SMOKE required.
- **Nafta placement:** production clinic runs in **SHARED** mode with **no process bind** and **exactly one** organization in the orch pool. Legacy callers without `organizationId` (hotel procedure-validate, `/app/booking`) resolve that sole pool member; multi-org pools fail closed. Staff routes require `era_clinic_session`; see [nest-public-routes.md](../module-maps/clinic/nest-public-routes.md). Print `/print/extra-ticket/[ticketId]` must keep request ALS (`enterRequestTenant`) so branding/catalog/stay queries in the same render stay bound. **Not this edition:** selling multi-tenant pool or automated topology migrate — [deployment-topology.md](../adr/deployment-topology.md). AC-CLI-TENANT stays 🟡 until field two-org UAT.

## Definition of Done (soft / scaffold)

- [ ] Unit / golden / integration tests for changed surface
- [ ] Stage-gate signoff under `reports/`
- [ ] Implementation-Matrix row updated (✅ only per canon §3.2)
- [ ] Product-Readiness-Matrix columns updated if UI/Demo/Pilot touched
- [ ] COVERAGE_MATRIX actor row(s) updated
- [ ] `npm run check:acceptance` PASS

## Definition of Done (pilot / GA)

- [ ] Pilot lab checklist signed
- [ ] Field AC not Scaffold ✅ until field proof
- [ ] Edition yaml `ga` only after `pilot_ready: true` + Pilot field

## Gate script

```bash
node scripts/run-clinic-stage-gate.mjs
```

## Honesty

- `gate[x]` ≠ Scaffold ✅ ≠ Pilot-ready  
- Do not write «all ✅» while any in-scope AC or Readiness layer is 🟡/❌  
- MODULES_CATALOG DONE ≠ edition `ga`
