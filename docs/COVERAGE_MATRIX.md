# ERA ecosystem — coverage matrix (index)

Capability rows are one file per satellite. Update that file. Do not paste rows back into this index.
IDs (`CLI-57`, `HOT-*`, and the same first-column IDs) are unchanged. Acceptance IDs (`AC-*`) stay in `docs/acceptance/`.

Cross-cutting staff auth: [PLATFORM-AUTH-UNIFIED](./coverage/shared.md#unified-staff-auth-cross-cutting) · [ADR unified-auth-and-sessions](./adr/unified-auth-and-sessions.md) · AC/PRM [Industry unified auth](./acceptance/Industry-Unified-Auth-Implementation-Matrix.md).

Find a row:

```bash
rg -n "^\\| CLI-57 \\|" docs/coverage
```

| Satellite | File |
|-----------|------|
| clinic | [`docs/coverage/clinic.md`](./coverage/clinic.md) |
| hotel | [`docs/coverage/hotel.md`](./coverage/hotel.md) |
| fnb | [`docs/coverage/fnb.md`](./coverage/fnb.md) |
| finance | [`docs/coverage/finance.md`](./coverage/finance.md) |
| crm | [`docs/coverage/crm.md`](./coverage/crm.md) |
| bank | [`docs/coverage/bank.md`](./coverage/bank.md) |
| bank-core | [`docs/coverage/bank-core.md`](./coverage/bank-core.md) |
| bank-dbo | [`docs/coverage/bank-dbo.md`](./coverage/bank-dbo.md) |
| construction | [`docs/coverage/construction.md`](./coverage/construction.md) |
| wholesale | [`docs/coverage/wholesale.md`](./coverage/wholesale.md) |
| retail | [`docs/coverage/retail.md`](./coverage/retail.md) |
| logistics | [`docs/coverage/logistics.md`](./coverage/logistics.md) |
| auto-service | [`docs/coverage/auto-service.md`](./coverage/auto-service.md) |
| orchestrator | [`docs/coverage/orchestrator.md`](./coverage/orchestrator.md) |
| data-hub | [`docs/coverage/data-hub.md`](./coverage/data-hub.md) |
| lab-connector | [`docs/coverage/lab-connector.md`](./coverage/lab-connector.md) |
| platform | [`docs/coverage/platform.md`](./coverage/platform.md) |
| shared | [`docs/coverage/shared.md`](./coverage/shared.md) |
| changelog (do not read unless asked) | [`docs/coverage/changelog.md`](./coverage/changelog.md) |

Status taxonomy and actor columns: [`docs/coverage/shared.md`](./coverage/shared.md).
Row-ID check: `node scripts/verify-coverage-split.mjs` (also `npm run check:acceptance`).

## Regeneration

```bash
node scripts/delivery-readiness.mjs          # engineering checkbox %
node scripts/readiness-strict-delivery.mjs   # SHIPPED-only % (excludes [~][s][h])
node scripts/readiness-coverage.mjs          # platform hooks §4
npm run report:ecosystem-readiness           # HTML dashboard (all apps, filters)
```

Interactive report: [ecosystem-readiness-report.html](./ecosystem-readiness-report.html).
