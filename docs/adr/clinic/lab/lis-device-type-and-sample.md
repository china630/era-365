# LIS device-type registry and sample spine (0.5.2)

The clinic lab is live. This ADR is the CLI-23 record for the device-type dictionary and the sample-level result actions. It replaces the missing `docs/adr/clinic/lis-connector.md` link.

## Device types

Analyzers are a global dictionary with stable ids (`orphee.mythic18`, `mindray.bs-series`, `wondfo.finecare-fs114`, plus the other drivers already in the connector profiles). A row holds vendor, model, driver, protocol, and the default code → ERA analyte map (including `unitFactor`). `lis_device.device_type_id` is nullable. `instrument_analyte_alias.device_type_id` is nullable.

Classification does not compare vendor, model, and protocol as exact strings. `Mythic` / `Mythic-C2` and `Mythic 18` / `mythic-c2 (CRC16/MODBUS)` are both `orphee.mythic18`.

The effective map is clinic `lis_code_map` over the device-type template. `GET /api/lis/v1/config` serves that map and `deviceTypeId`, so the connector and the server classify a code the same way. Mythic defaults follow spec §8: `MON`/`MON%` → `MXD#`/`MXD%`, `GRA`/`GRA%` → `NEUT#`/`NEUT%`, `LYM`/`LYM%` → `LYMPH#`/`LYMPH%`, `PCT` → `PLT-PCT`. Identity for `PCT` stays forbidden. A device code that contains a comma is rejected.

## Listeners

Device-type templates and `instrument-analyte-aliases.csv` match analyzer OBX keys by `deviceCode`, full `deviceName`, or the same string with a trailing `(… Method)` stripped (Mindray Creatinine/Glucose). Tenant `lis_code_map` short keys are unchanged; resolution falls through to template + platform aliases when the DB alias table is empty. Catalog `decimals` null → **one** decimal half-up for display and distributor `valueNorm`; raw ingest is not rewritten.

`POST /api/lis/v1/listeners` (and register, when the connector is already ACTIVE and sends listeners) upserts one `lis_device` per local listener. The match key is connector + listener name. An existing row keeps its stored runtime config and send mode, so ports and ACK are not rewritten. Config is stored only when the row has none, and only from the payload the connector sent. When the device has no code map and a template exists, the template is applied; `needsReview` entries stay `DRAFT`. Each create, type fill, and template apply is audited.

## Backfill

`POST /api/admin/lis-connectors/:id/backfill-devices` (permission `LIS_CONNECTOR_ADMIN`, body `{ "dryRun": true }` by default) writes nothing and returns:

`dryRun`, `connectorId`, `devicesCreated`, `rawMatched`, `rawAmbiguous`, `rawUnmatched`, `rawRedistributed`, `rawSkipped`, `rawDedupeCollisions`, `patients`. A `dedupeKey` collision is counted and that row is skipped. Dry-run reports the same count and writes nothing.

`dryRun: false` creates missing devices from observed `deviceName` values without a runtime config, sets `lisDeviceId`, and rewrites `dedupeKey` to the device-based key so a later resend of the same message is the same row. It re-queues `UNRECOGNIZED` rows whose reason is `NO_DEVICE` or `NO_CODE_MAP`. `DISTRIBUTED`, `RELEASED`, `RECALLED`, and rows that already point at a `LabResult` are not updated. The same function is `npx tsx scripts/lis-backfill-devices.ts --org <id> --connector <id>` (add `--apply` only after the dry-run counts look right).

Saving a code map re-queues `lab_raw_result` rows for that `lisDeviceId` and, when the device has none, rows of the same connector whose listener name matches and whose `lisDeviceId` is still null. Those rows receive the device id before distribution. `lab_device_result` is updated as before.

Insert of a raw result treats the legacy connector-based dedupe key and the device-based key as the same message. A hit does not create a second row and does not enqueue another distribution.

## Sample

`ID-ni dəyiş` and `Səhv nümunə` act on every current row of the sample in one transaction. The sample is the accession plus the device (or connector) plus the Asia/Baku received day, so a reused number on another day or another analyzer is left alone. The accession is kept (a historical `|relink:` suffix is removed). Rows are updated in place. They are not copied.

«Kod təyin et» on the connector splits a comma-joined raw name into one row per instrument code. Each row picks an analyte (search, prefilled from the effective code map, otherwise the Mythic dictionary). The server, the connector and the contract still reject a comma inside a single device code.

Clicking a sample id opens one sample card and filters Lövhə, Gələnlər and Uyğunsuz to that accession.

On the patient board, a code the device-type map recognises fills the ordered panel. An unrecognised code is attached only when that same sample already has a recognised row on a panel. A sample with no recognised code stays on Uyğunsuz and is not placed on a patient panel. The sample group uses the listener name (then the connector), so a row that already has `lisDeviceId` and a row that does not still share one group. The sample id is the operator note, otherwise the instrument sample reference, on the server and on all three connector tabs. Listener bind matches that name only. Server config never overwrites an existing listener port or ACK. A code-map template is applied only when the device row is created. Rematch of a null `lisDeviceId` resolves the listener by connector and name before distribution. A resend without `lisDeviceId` after backfill is the same message. Backfill reports a `dedupeKey` collision and skips that row. Moving a sample also moves the linked `lab_device_result` onto the new patient. Open-order search for binding excludes `PUBLISHED` and non-lab orders.

## Migration

`20261214200000_lis_device_type_registry` creates `lis_device_type`, adds the two nullable foreign keys, backfills type ids, and points Mythic `GRA`/`GRA%` aliases at `NEUT#`/`NEUT%`. It does not change `lis_device.config`.
