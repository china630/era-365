| Suite | AC |
|-------|----|
| `era-clinic/src/domain/procedure/__tests__/consumable-delivery.spec.ts` | CLI-47 / CLI-SVC-CONS-01 (mode, no double stock) |
| `era-clinic/src/domain/procedure/__tests__/service-consumable-basis.spec.ts` | CLI-SVC-CONS-01 (PER_COLLECTION, recollect, empty visit) |
| `era-clinic/__tests__/cli-ops-negative.spec.ts` | AC-CLI-OPS |
| `era-clinic/__tests__/cli-pt-negative.spec.ts` | AC-CLI-PT |
| `era-clinic/__tests__/cli-md-negative.spec.ts` | AC-CLI-MD |
| `era-clinic/__tests__/cli-san-negative.spec.ts` | AC-CLI-SAN |
| `era-clinic/__tests__/procedure-order-trace.spec.ts` | AC-CLI-MD / AC-CLI-SAN (CLI-38 SA Trace shape) |
| `era-clinic/__tests__/episode-procedure-journal.spec.ts` | AC-CLI-MD / AC-CLI-SAN (CLI-38 SA course procedure feed) |
| `era-clinic/__tests__/icd10-catalog.spec.ts` | AC-CLI-SAN (CLI-39) + AC-CLI-PT (CLI-40) selectable ICD |
| `era-clinic/__tests__/cli-lab-negative.spec.ts` | AC-CLI-LAB |
| `era-clinic/__tests__/lab-order-pay-gate.spec.ts` | AC-CLI-LAB (paid unpaid journal gate) |
| `era-clinic/__tests__/diagnostics-ticket-refs.spec.ts` | AC-CLI-LAB / AC-CLI-ASSIGN (lab/visit folio keys ≠ `clinic-ticket-`) |
| `era-clinic/__tests__/cli-print-negative.spec.ts` | AC-CLI-PRINT |
| `era-clinic/__tests__/print-lab-omit-empty.spec.ts` | AC-CLI-PRINT (lab blank omit empty/dash/echo) |
| `era-clinic/__tests__/cli-cap-negative.spec.ts` | AC-CLI-CAP |
| `era-clinic/__tests__/capacity-thresholds.spec.ts` | AC-CLI-CAP (tenant thresholds / guest-eq mode) |
| `era-clinic/__tests__/cli-cash-negative.spec.ts` | AC-CLI-CASH |
| `era-clinic/__tests__/cli-rbac-negative.spec.ts` | AC-CLI-RBAC (Wave 1) |
| `era-clinic/__tests__/cli-rbac-admin-negative.spec.ts` | AC-CLI-RBAC (Wave 2) |
| `era-clinic/__tests__/admin-api-prefix-inventory.spec.ts` | AC-CLI-RBAC (admin API map inventory) |
| `era-clinic/scripts/audit-admin-api-map.mjs` | AC-CLI-RBAC (assertClinicAdmin* ↔ ADMIN_API_PREFIX_PERMISSIONS) |
| `era-clinic/__tests__/cli-rbac-ops-negative.spec.ts` | AC-CLI-RBAC (Wave 3) |
| `era-clinic/__tests__/clinic-page-route-inventory.spec.ts` | AC-CLI-RBAC (Wave 3 page fail-closed) |
| `era-clinic/__tests__/clinic-system-roles.spec.ts` | AC-CLI-RBAC (system seed + custom role model) |
| `era-clinic/__tests__/entity-matrix.spec.ts` | AC-CLI-RBAC (catalog v2 entity grid uniqueness) |
| `era-clinic/__tests__/clinic-role-admin.spec.ts` | AC-CLI-RBAC (create/delete/staffKind/assign API rules) |
