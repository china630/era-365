# ERA Lab Connector 0.2.1

Portable Windows app (Go + Wails v3) for laboratory analyzers: receive-only capture, lab tech UI (**Analizlər**), settings, tray.

## Build

```powershell
.\build.ps1
```

`-Capture` is accepted as a no-op alias. The script:

1. Syncs embedded ERA catalog from Clinic seed JSON (read-only)
2. Generates Wails bindings
3. Builds frontend (`check-i18n` + `tsc`)
4. Runs `wails3 build` (GUI subsystem, icon, version) — **no second `go build`**
5. Runs `cmd/verify-exe` (Subsystem=GUI, version `0.2.1`, icon)
6. Writes `bin\portable.flag`, examples, `.sha256`

## Lab PC package

Copy from `bin\`:

- `era-lab-connector.exe`
- `portable.flag`
- `capture.yaml.example` (keep existing lab `capture.yaml` if present)
- `settings.yaml.example` → becomes `settings.yaml` on first run

## Modes

- **Receive-only / offline** by default (no ERA sync in 0.2.x)
- Service PIN stored as bcrypt only (`servicePin: bcrypt:$2a$…`); pause requires in-window confirm
- `--minimized` — start hidden (autostart)
- Autostart: HKCU Run, **off** by default (Parametrlər → Ümumi)

## UI

- Lab: Analizlər, Uyğunsuz, Cihazlar, Parametrlər
- Service mode: raw packets, diagnostics, export, test map, logs
- Patient row shows `P-002683` until ERA directory sync (stub `PatientDirectory`)

## Core tests

```powershell
go test ./internal/core/... -count=1
go vet ./internal/core/...
```

## UAT

See `UAT-APP-V0.2.md` and earlier `UAT-CONNECTOR-FIXES.md`.
