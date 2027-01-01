<!-- created 2026-12-06 for apps/era-lab-connector (Go + Wails desktop agent) -->

# ERA Lab Connector module map

Portable Windows agent: `apps/era-lab-connector` (Go + Wails v3 + React/Vite). Pairs with clinic LIS (`era-clinic` `/lis/*`). Specs: `docs/era-lis-v0.4-spec.md`, `docs/era-lab-connector-v0.4.6-send-and-ui-cursor-prompt.md`, glossary `docs/era-lis-ui-glossary.md`, UAT `docs/UAT-APP-V0.4.6.md` and `docs/UAT-APP-V0.4.7.md`. Local mock UI: `VITE_MOCK=1` on Vite **9245**; `npm run qa:ui -- --project=lab-connector`.

## Shell (0.5.2 server)

Clinic serves `deviceTypeId` and the effective code map (clinic overrides, then the device-type template) on `GET /api/lis/v1/config`. `POST /api/lis/v1/listeners` upserts listeners without rewriting an existing port or ACK config. Sample move and unmatch update every row of the sample in place. ADR `docs/adr/clinic/lab/lis-device-type-and-sample.md`. The connector reports each listener (`deviceTypeId`, live addr, ACK) on register and on every config refresh, stores the returned `lisDeviceId`, and sends it on raw results. It does not send `sendMode`. Binding matches the listener name only, and a server config refresh never overwrites the live port or ACK. A code-map template is applied only when the device row is created. The sample id on Lövhə, Gələnlər and Uyğunsuz is the operator note, otherwise the instrument sample reference. A sample with no recognised code stays on Uyğunsuz and is not placed on a patient panel. An unrecognised code that shares a sample with a recognised code stays on that sample. Change ID and wrong-sample sit on the sample header. «Kod təyin et» is one row per instrument code.

## Shell (0.5.2)

Version `0.5.2` (`ConnectorService.Version`, user-agent `ERA-Lab-Connector/0.5.2`). «Kod təyin et» is one row per instrument code, with analyte search prefilled from the server map. Clicking a sample id opens one sample card and filters Lövhə, Gələnlər and Uyğunsuz to that sample. A fully unrecognised packet that names a patient stays on Uyğunsuz. Release notes `apps/era-lab-connector/release-notes/0.5.2.md`. UAT `docs/UAT-APP-V0.5.2.md`.

Toolbar date filters Uyğunsuz and Gələnlər with the same inclusive `receivedAt` window as Lövhə (one day or «through today»). Lövhə lists row numbers and a patient counter; «Son vaxt» is ERA `receivedAt` (tooltip). Tabs have a one-line hint (board / unmatched / incoming). Panel status badges use distinct colours (`panel-badge-*`, not the red nav count badge). Patient id displays as six digits without duplicating sample id. Numeric cells round to **one** decimal for display when catalog `decimals` is null (raw `valueRaw` / stored lab value unchanged). A device unit that differs from the panel/catalog unit shows `board.unitMismatch` (no silent unit swap). `source: MANUAL` rows with no device name show `device.manualEntry`, not Naməlum cihaz.

## Shell (0.5.1)

Version `0.5.1` (`ConnectorService.Version`, user-agent `ERA-Lab-Connector/0.5.1`). The toolbar date is the start of a window through today (`YYYY-MM-DD/YYYY-MM-DD` on `PatientsBoardJSON` → clinic `dateFrom`/`dateTo`). The board filters on clinic `receivedAt`. Lövhə headers sort. A completed panel is dimmed and has no send button. Unordered raws render on the patient card. Link-to-order uses `openForPatient` on the existing lab-orders binding, which calls `GET /api/lis/patients/:ref/open-orders`. Unmatched summary counts the same rows as the open list. HL7 text is decoded before parse so latin1 µ stays `µmol/L`. Packet size is set from the wire and is not overwritten with 0. Incoming status stays pending until the outbox says BUFFERED or APPLIED. Release notes `apps/era-lab-connector/release-notes/0.5.1.md`. UAT `docs/UAT-APP-V0.5.1.md`.

## Shell (0.5.0)

Version `0.5.0` (`ConnectorService.Version`, user-agent `ERA-Lab-Connector/0.5.0`). The analyte dictionary and device code maps are the `analytes` and `devices[].codeMap` arrays on `GET /api/lis/v1/config`. A closed order (`orderClosed` / `status: CLOSED`) is a final queue state and the az label is **Bağlanıb**. The chemistry analyzer label is **Mindray BS-240Pro** (`humanDeviceLabel` for `mindray`, `mindray-hl7`, BS-240, BS-240Pro). BC-6000 / BC-6200 stay **Mindray BC (HL7)**. Release notes `apps/era-lab-connector/release-notes/0.5.0.md`. UAT `docs/UAT-APP-V0.5.0.md`. The Windows release workflow is not run on pull requests.

## Shell (0.4.8)

Analyzers are TCP clients. The connector listens (`tcp-server` on 7118 / 8001 / 8002). Sleep or power-off drops the session without FIN/RST. The accept loop survives errors and rebinds with backoff if `Listen` itself fails. A new connection from the same device IP closes the previous socket. TCP keepalive (15s / 5s / 3) ends a dead session; `connIdleSec: 0` (default) does not treat a quiet live session as a fault and does not cut an MLLP frame. A complete result is stored in the local outbox (`INBOX`, then the ERA send row) before ACK. Resends match on MSH-10 or sample+test+timestamp (Finecare sample is OBR-2). A duplicate is ACKed again and is omitted from Incoming, and it is not posted to ERA twice. Finecare ACK framing mirrors the inbound frame (`mirror`; explicit `mllp` or `bare` overrides; the old `none` default is upgraded). The ACK is `ACK^R01` with echoed MSH-12/16/17/18 and `MSA|AA|<MSH-10>`. Status bar and Port / listener status show connected or disconnected since Asia/Baku time and refresh about every 10s. Tray notice after `deviceOfflineNotifyMin` (default 10). `tcp-client` dials forever with backoff 5s–60s.

## Shell (0.4.7)

| Surface | Notes |
|---------|--------|
| MenuBar / ShellTabs / Toolbar / StatusBar | `frontend/src/shell/*`; language under Görünüş → Dil (`SetLanguage` → `settings.yaml`) |
| Tabs | Pasiyent lövhəsi · Uyğunsuz · Gələnlər (Ctrl+1/2/3) |
| Dialogs only | Parametrlər / Cihazlar / Alətlər — no in-body settings page |
| Alətlər → Hadisə jurnalı | `ListDiagnosticJournalJSON` → `{ journal[], currentStatus[] }`; live errors in **Cari vəziyyət**, history below with dedup `count` / `at` / `atEnd` (×N) |

## Manual entry and wrong ID (0.4.8)

- Patient board: **Əl ilə əlavə et** → `LookupManualEntryJSON` → `GET /api/lis/v1/manual-entry` (HMAC). Panels and qualitative options are tenant catalog rows, not a hardcoded blank. Save is `EnqueueManualResultsJSON` (`source=MANUAL`) into the local outbox before send.
- Incoming: matched id plus ERA name (`GET /api/lis/v1/patients/labels`). **Изменить ID** rewrites an unsent outbox row and keeps the raw frame (`RelinkIncomingJSON`). Already-sent rows are recalled from the board (`POST /api/lis/raw-results/:id/move`, permission `lis.results.match`). **Не тот образец** calls `POST .../unmatch`.
- Service PIN is required when one is configured, same as deleting a failed queue item.
- Uyğunsuzlar **ID daxil et** accepts a packet row or a held outbox row that has no unmatched-table item yet (0.4.7 disks included). A missing id returns `not_found`, shown as `unmatched.notFound` in az/ru/en.

## Capture / fixtures

- Config: `capture.yaml` (+ example). Engine: `internal/core/capture`.
- Frames: `testdata/frames/{mindray,finecare,mythic}/` + `*.expected.json`; folder test `frames_dir_test.go`. Lab-PC Mindray: `testdata/mindray/from_lab_pc.hl7` (optional).
- Diagnostic journal: SQLite `diagnostic_journal` (v5: `count`, `at_end`); writers via `AppendDiagnosticJournal` on device/listener/ERA/heartbeat/frame reject/send-mode/shift login.

## Build

`.\build.ps1` → bindings + frontend build + `wails3 build` + `verify-exe` → `bin/era-lab-connector.exe` (+ portable.flag, examples, `.sha256`). When `D:\tools\go` is absent the script uses Go, Node, and `wails3` already on PATH.

GitHub Release workflow `.github/workflows/lis-connector-release.yml` runs that script on `windows-latest` (tag `lis-connector-v*`, or `workflow_dispatch` with version default `0.5.0`). It publishes prerelease `lis-connector-v<version>` assets `era-lab-connector-<version>-windows-amd64.exe`, a zip of the portable files, and `SHA256SUMS.txt`. It does not run on pull requests or on push to `dev`/`master`. Field UAT stays open. The exe is not Authenticode-signed.
