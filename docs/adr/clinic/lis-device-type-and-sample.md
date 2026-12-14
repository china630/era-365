# LIS device-type registry and sample spine (0.5.2)

The clinic lab is live. This ADR is the CLI-23 record for the device-type dictionary and the sample-level result actions. It replaces the missing `docs/adr/clinic/lis-connector.md` link.

## Device types

Analyzers are a global dictionary with stable ids (`orphee.mythic18`, `mindray.bs-series`, `wondfo.finecare-fs114`, plus the other drivers already in the connector profiles). A row holds vendor, model, driver, protocol, and the default code → ERA analyte map (including `unitFactor`). `lis_device.device_type_id` is nullable. `instrument_analyte_alias.device_type_id` is nullable.

Classification does not compare vendor, model, and protocol as exact strings. `Mythic` / `Mythic-C2` and `Mythic 18` / `mythic-c2 (CRC16/MODBUS)` are both `orphee.mythic18`.

The effective map is clinic `lis_code_map` over the device-type template. `GET /api/lis/v1/config` serves that map and `deviceTypeId`, so the connector and the server classify a code the same way. Mythic defaults follow spec §8: `MON`/`MON%` → `MXD#`/`MXD%`, `GRA`/`GRA%` → `NEUT#`/`NEUT%`, `LYM`/`LYM%` → `LYMPH#`/`LYMPH%`, `PCT` → `PLT-PCT`. Identity for `PCT` stays forbidden. A device code that contains a comma is rejected.

## Listeners

`POST /api/lis/v1/listeners` (and register, when the connector is already ACTIVE and sends listeners) upserts one `lis_device` per local listener. The match key is connector + listener name. An existing row keeps its stored runtime config and send mode, so ports and ACK are not rewritten. Config is stored only when the row has none, and only from the payload the connector sent. When the device has no code map and a template exists, the template is applied; `needsReview` entries stay `DRAFT`. Each create, type fill, and template apply is audited.

## Backfill

`POST /api/admin/lis-connectors/:id/backfill-devices` with `{ "dryRun": true }` (the default) reports counts and writes nothing. `--apply` / `dryRun: false` creates missing devices from observed `deviceName` values without a runtime config, sets `lisDeviceId` on raw rows that have none, and re-queues `UNRECOGNIZED` rows whose reason is `NO_DEVICE` or `NO_CODE_MAP`. `DISTRIBUTED` rows and rows that already point at a `LabResult` are not updated. The same function is `era-clinic/scripts/lis-backfill-devices.ts`.

Saving a code map also re-queues those raw rows for that device and runs the distributor. `rematchUnrecognizedAfterCodeMaps` still updates `lab_device_result`.

## Sample

`ID-ni dəyiş` and `Səhv nümunə` act on every current row of the sample. The sample key is kept (a historical `|relink:` suffix is removed). Rows are updated in place. They are not copied.

On the patient board, a code the device-type map recognises fills the ordered panel. An unrecognised code on a sample that already matches an order stays on that panel. `Sifarişsiz` is only a recognised analyte with no ordered panel. Open-order search for binding excludes `PUBLISHED` and non-lab orders.

## Migration

`20261214200000_lis_device_type_registry` creates `lis_device_type`, adds the two nullable foreign keys, backfills type ids, and points Mythic `GRA`/`GRA%` aliases at `NEUT#`/`NEUT%`. It does not change `lis_device.config`.
