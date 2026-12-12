# LIS board window, closed panels, and profile templates (0.5.1)

## Board date

`GET /api/lis/patients/board` filters `LabRawResult.receivedAt`.

- `date=YYYY-MM-DD` is that Asia/Baku day only (unchanged).
- `dateFrom` and `dateTo` are an inclusive day window. `dateFrom` without `dateTo` ends today when the start is earlier than today.
- The connector toolbar sends `YYYY-MM-DD` for today and `YYYY-MM-DD/YYYY-MM-DD` when the operator picks an earlier start. `ListPatientsBoard` turns a pair into `dateFrom` and `dateTo`.
- Open orders with `createdAt` on or after the window end are not added by `includeOpen`.
- `observedAt` is not the filter. Mythic 18 can still report 2029 on the wire. Ingest may copy a bad analyzer clock into `rawFrame.deviceObservedAt` (`lis-instrument-clock.md`). The board does not sort or filter on that field.

## Closed panels

`GET /api/lis/patients/:ref/board` includes a COMPLETED lab item when it stores a result with a value and `recalledAt` null. The panel is `readOnly`, `sendable: false`, `itemStatus: COMPLETED`. The connector dims it and hides the send button. Open panels are unchanged. Rows that match no panel stay in `unordered`.

## Why `lis_profile_template` was empty in production

`syncLisProfileTemplatesFromCatalog` ran only from an admin HTTP action. `db:seed` did not call it. The droplet entrypoint runs `db:seed` only when `RUN_SEED=true`, which production leaves off. Nest boot now calls `ensureLisProfileTemplates`, and `db:seed` upserts the same catalog. A missing catalog file is logged and does not stop boot.

`prisma/seed-data/lis-code-map-templates/*.json` is a different catalog. Those rows become `lis_code_map` only when an admin applies a template to an existing `lis_device`. A device row needs a connector. Empty `lis_device` and `lis_code_map` stay empty until a connector registers a device. The distributor then reports `NO_DEVICE` when `lisDeviceId` is null, and `NO_CODE_MAP` when the device exists but the code is unmapped. Seeding profile templates does not create those rows.

Finecare device code `70` and the name `Total IgE` map to catalog `IGE-TOT`. Mindray `Total Cholesterol` stays `CHOL`. `AST/ALT` stays ignored: the catalog has `AST` and `ALT` and no ratio code.
