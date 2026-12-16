## Preset `inpatient_day`

| Route | API |
|-------|-----|
| `/inpatient` | Ward tiles; `/api/inpatient` register/refuse/admit/transfer/discharge (`admissionKind`, `source`); `?view=registered`; diagnoses `…/[id]/diagnoses`; vitals `…/[id]/vitals`; orders `…/[id]/orders` |
| `/inpatient/census` | `GET /api/inpatient?view=census` — EraDataGrid of ADMITTED rows |
| cron | `POST /api/cron/inpatient-mar-generate` — MAR DUE rows (48h); `POST /api/cron/inpatient-daily-charges` |
