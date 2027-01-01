# ERA Clinic — ADR index

Subsystem folders so agents touch **one screen area** without loading unrelated canon.

| Subsystem | Folder | Focus |
|-----------|--------|--------|
| Shared clinic | [common/](./common/) | Presets, RBAC, scheduling layers, inpatient, portal, catalogs |
| Lab / analyses | [lab/](./lab/) | LIS board, devices, diagnostic catalog, paid labs from episode |
| Sanatorium | [sanatorium/](./sanatorium/) | Courses, package assign, procedure day-ops, Nafta quotas |

**Reference-only gap/benchmark docs** moved to [`docs/archive/competitors/`](../../archive/competitors/).

## Files by subsystem

### common

- [clinic-admin-nav-ia.md](./common/clinic-admin-nav-ia.md) (1.8 KB)
- [clinic-cashier-ops.md](./common/clinic-cashier-ops.md) (2.7 KB)
- [clinic-catalog-base-and-org-overlay-seeds.md](./common/clinic-catalog-base-and-org-overlay-seeds.md) (3.3 KB)
- [clinic-catalog-template-overlay.md](./common/clinic-catalog-template-overlay.md) (4.0 KB)
- [clinic-clinical-notes.md](./common/clinic-clinical-notes.md) (2.0 KB)
- [clinic-doctor-confirmed-fifo-planning.md](./common/clinic-doctor-confirmed-fifo-planning.md) (8.1 KB)
- [clinic-domain-permissions-and-rbac.md](./common/clinic-domain-permissions-and-rbac.md) (16.3 KB)
- [clinic-episode-as-clinical-course.md](./common/clinic-episode-as-clinical-course.md) (11.7 KB)
- [clinic-episode-care-team.md](./common/clinic-episode-care-team.md) (6.6 KB)
- [clinic-hotel-capacity-foresight.md](./common/clinic-hotel-capacity-foresight.md) (3.6 KB)
- [clinic-icd10-catalog.md](./common/clinic-icd10-catalog.md) (6.0 KB)
- [clinic-inpatient-deferred-waves.md](./common/clinic-inpatient-deferred-waves.md) (1.0 KB)
- [clinic-inpatient-mvp.md](./common/clinic-inpatient-mvp.md) (2.2 KB)
- [clinic-its-insurance-adapters.md](./common/clinic-its-insurance-adapters.md) (1.3 KB)
- [clinic-multi-resource-scheduling.md](./common/clinic-multi-resource-scheduling.md) (5.4 KB)
- [clinic-nest-native-controllers.md](./common/clinic-nest-native-controllers.md) (1.6 KB)
- [clinic-paid-doctor-visit-validity.md](./common/clinic-paid-doctor-visit-validity.md) (3.4 KB)
- [clinic-patient-assignment-ledger.md](./common/clinic-patient-assignment-ledger.md) (2.1 KB)
- [clinic-patient-clinical-demographics.md](./common/clinic-patient-clinical-demographics.md) (2.9 KB)
- [clinic-physio-site-catalog.md](./common/clinic-physio-site-catalog.md) (6.4 KB)
- [clinic-portal-v2.md](./common/clinic-portal-v2.md) (0.8 KB)
- [clinic-practitioner-shifts.md](./common/clinic-practitioner-shifts.md) (4.0 KB)
- [clinic-print-forms.md](./common/clinic-print-forms.md) (3.9 KB)
- [clinic-procedure-consumable-ttk.md](./common/clinic-procedure-consumable-ttk.md) (3.3 KB)
- [clinic-product-lines-and-presets.md](./common/clinic-product-lines-and-presets.md) (8.7 KB)
- [clinic-scheduling-time-layers.md](./common/clinic-scheduling-time-layers.md) (10.4 KB)
- [clinic-service-consumables.md](./common/clinic-service-consumables.md) (7.7 KB)
- [clinic-service-route-axes.md](./common/clinic-service-route-axes.md) (2.1 KB)
- [clinic-staff-duty-roster.md](./common/clinic-staff-duty-roster.md) (15.1 KB)
- [clinic-stay-room-source.md](./common/clinic-stay-room-source.md) (1.3 KB)
- [clinic-telehealth-jitsi.md](./common/clinic-telehealth-jitsi.md) (0.8 KB)
- [clinic-walk-in-party.md](./common/clinic-walk-in-party.md) (2.6 KB)
- [closed-unpaid-status.md](./common/closed-unpaid-status.md) (3.3 KB)

### lab

- [clinic-diagnostic-catalog-db.md](./lab/clinic-diagnostic-catalog-db.md) (3.0 KB)
- [clinic-paid-diagnostics-from-episode.md](./lab/clinic-paid-diagnostics-from-episode.md) (5.4 KB)
- [lis-board-v051.md](./lab/lis-board-v051.md) (2.2 KB)
- [lis-device-type-and-sample.md](./lab/lis-device-type-and-sample.md) (5.8 KB)
- [lis-instrument-clock.md](./lab/lis-instrument-clock.md) (1.1 KB)

### sanatorium

- [clinic-bath-week-rhythm.md](./sanatorium/clinic-bath-week-rhythm.md) (6.3 KB)
- [clinic-course-without-room.md](./sanatorium/clinic-course-without-room.md) (4.3 KB)
- [clinic-episode-procedure-assign-modal-history.md](./sanatorium/clinic-episode-procedure-assign-modal-history.md) (57.3 KB)
- [clinic-episode-procedure-assign-modal.md](./sanatorium/clinic-episode-procedure-assign-modal.md) (23.2 KB)
- [clinic-extra-procedure-route.md](./sanatorium/clinic-extra-procedure-route.md) (7.9 KB)
- [clinic-guest-blank-after-payment.md](./sanatorium/clinic-guest-blank-after-payment.md) (1.4 KB)
- [clinic-open-attendance.md](./sanatorium/clinic-open-attendance.md) (7.4 KB)
- [clinic-package-assign-holes-and-card.md](./sanatorium/clinic-package-assign-holes-and-card.md) (3.6 KB)
- [clinic-package-assign-v3-modal.md](./sanatorium/clinic-package-assign-v3-modal.md) (5.6 KB)
- [clinic-package-assign-v3.md](./sanatorium/clinic-package-assign-v3.md) (3.2 KB)
- [clinic-paid-placement-settings.md](./sanatorium/clinic-paid-placement-settings.md) (1.2 KB)
- [clinic-procedure-day-ops.md](./sanatorium/clinic-procedure-day-ops.md) (19.4 KB)
- [clinic-procedure-load-matrix.md](./sanatorium/clinic-procedure-load-matrix.md) (2.7 KB)
- [clinic-session-param-change.md](./sanatorium/clinic-session-param-change.md) (1.3 KB)
- [nafta-compose-sell-and-doctor-bonus.md](./sanatorium/nafta-compose-sell-and-doctor-bonus.md) (4.9 KB)
- [nafta-episode-per-pax.md](./sanatorium/nafta-episode-per-pax.md) (2.5 KB)
- [nafta-medical-sku-dual-run.md](./sanatorium/nafta-medical-sku-dual-run.md) (2.4 KB)
- [nafta-program-quota-knots.md](./sanatorium/nafta-program-quota-knots.md) (19.3 KB)
- [sanatorium-vnext.md](./sanatorium/sanatorium-vnext.md) (17.0 KB)

**Living implementation tracker:** `.cursor/plans/clinic_medical_full_*.plan.md`
**Acceptance:** `docs/acceptance/Clinic-*` · Edition: `docs/editions/clinic.yaml`

## Locked architecture (summary)

- One clinical satellite `era-clinic`; presets `outpatient` / `inpatient_day` / `sanatorium_clinical` / `wellness`.
- Sanatorium business = hotel + clinic compose ([sanatorium-vnext.md](./sanatorium/sanatorium-vnext.md)).
- Guest door = `ClinicalEpisode.roomNumber` ([clinic-stay-room-source.md](./common/clinic-stay-room-source.md)).
- Domain HTTP = `era-clinic/nest/native/controllers` ([clinic-nest-native-controllers.md](./common/clinic-nest-native-controllers.md)).
