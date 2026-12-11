# Build ERA Lab Connector (Wails v3) — GUI subsystem only (no console re-link).
# Usage: .\build.ps1 [-Version 0.5.0]
# -Capture is accepted as a no-op alias.
#
# Developer PCs that keep Go under D:\tools\go still use that toolchain.
# GitHub-hosted runners (and any machine without that folder) use Go, Node,
# and wails3 already on PATH. actions/setup-go + setup-node provide them.
param(
  [switch]$Capture,
  [string]$Version = ""
)
$ErrorActionPreference = "Stop"
# Native failures are reported via $LASTEXITCODE below (Windows PowerShell 5.1
# and PowerShell 7). Do not let 7.4+ turn them into a second error record.
$PSNativeCommandUseErrorActionPreference = $false

function Get-ConnectorSourceVersion {
  $path = Join-Path $PSScriptRoot "internal\app\connector_api.go"
  if (-not (Test-Path -LiteralPath $path)) { throw "missing $path" }
  $text = Get-Content -LiteralPath $path -Raw
  $pattern = 'func \(s \*ConnectorService\) Version\(\) string \{ return "([^"]+)" \}'
  $m = [regex]::Match($text, $pattern)
  if (-not $m.Success) {
    throw "ConnectorService.Version() literal not found in $path"
  }
  return $m.Groups[1].Value
}

$sourceVersion = Get-ConnectorSourceVersion
if ([string]::IsNullOrWhiteSpace($Version)) {
  $Version = $sourceVersion
} elseif ($Version -ne $sourceVersion) {
  throw "requested version $Version does not match ConnectorService.Version() $sourceVersion"
}

# Local dev machines keep Go under D:\tools\go. Anywhere else, leave PATH alone.
$localGo = "D:\tools\go"
if (Test-Path -LiteralPath $localGo) {
  $env:GOBIN = Join-Path $localGo "bin"
  $env:GOPATH = $localGo
  $env:GOMODCACHE = Join-Path $localGo "pkg\mod"
  $env:GOCACHE = Join-Path $localGo "cache"
  $env:Path = "$(Join-Path $localGo 'bin');C:\Program Files\Go\bin;" + $env:Path
} else {
  Write-Host "D:\tools\go not present; using Go already on PATH"
}
$env:CGO_ENABLED = "0"

Set-Location $PSScriptRoot

foreach ($cmd in @("node", "npm", "go", "wails3")) {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    throw "$cmd is not on PATH. Install it, or on GitHub Actions run setup-node, setup-go, and 'go install github.com/wailsapp/wails/v3/cmd/wails3@v3.0.0' before build.ps1."
  }
}

Write-Host "Building ERA Lab Connector $Version"

Write-Host "Sync ERA lab catalog (read-only clinic seeds)..."
node (Join-Path $PSScriptRoot "scripts\sync-era-catalog.mjs")
if ($LASTEXITCODE -ne 0) { throw "sync-era-catalog failed" }

Write-Host "Generating Wails bindings..."
wails3 generate bindings -ts -names ./...
if ($LASTEXITCODE -ne 0) { throw "wails3 generate bindings failed" }

# Dictionaries in frontend/src/i18n are committed and are ahead of
# scripts/gen-i18n.mjs (hasMsg, code.*, board.itemStatus.noDefinition).
# Running that generator overwrites them and tsc fails. check-i18n still
# requires az/ru/en to share one key set. Regenerate only on purpose:
#   node frontend/scripts/gen-i18n.mjs
Write-Host "Frontend i18n check + build..."
Push-Location frontend
try {
  if (-not (Test-Path node_modules)) {
    npm install
    if ($LASTEXITCODE -ne 0) { throw "npm install failed" }
  }
  node (Join-Path (Get-Location) "scripts\check-i18n.mjs")
  if ($LASTEXITCODE -ne 0) { throw "check-i18n failed" }
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "frontend build failed" }
} finally {
  Pop-Location
}

Write-Host "Building wails app (production, -H windowsgui via Taskfile)..."
wails3 build
if ($LASTEXITCODE -ne 0) { throw "wails3 build failed" }

$exe = Get-ChildItem -Path (Join-Path $PSScriptRoot "bin"), (Join-Path $PSScriptRoot "build\bin") -Filter "era-lab-connector.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $exe) { throw "exe not found after wails3 build" }

$binDir = $exe.DirectoryName
Copy-Item (Join-Path $PSScriptRoot "capture.yaml.example") (Join-Path $binDir "capture.yaml.example") -Force
Copy-Item (Join-Path $PSScriptRoot "settings.yaml.example") (Join-Path $binDir "settings.yaml.example") -Force -ErrorAction SilentlyContinue
if (-not (Test-Path (Join-Path $binDir "capture.yaml"))) {
  Copy-Item (Join-Path $binDir "capture.yaml.example") (Join-Path $binDir "capture.yaml") -Force
}
if (-not (Test-Path (Join-Path $binDir "settings.yaml"))) {
  Copy-Item (Join-Path $binDir "settings.yaml.example") (Join-Path $binDir "settings.yaml") -Force -ErrorAction SilentlyContinue
}
Set-Content -Path (Join-Path $binDir "portable.flag") -Value "1" -Encoding ascii

Write-Host "verify-exe..."
go run ./cmd/verify-exe $exe.FullName
if ($LASTEXITCODE -ne 0) { throw "verify-exe failed" }

$hash = (Get-FileHash $exe.FullName -Algorithm SHA256).Hash.ToLower()
Set-Content -Path ($exe.FullName + ".sha256") -Value "$hash  $($exe.Name)" -Encoding ascii
Write-Host "EXE: $($exe.FullName)"
Write-Host "SHA256: $hash"
Write-Host "Size bytes: $($exe.Length)"
# Authenticode (out of this wave) — uncomment when cert available:
# & "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.0.22621.0\x64\signtool.exe" sign /fd SHA256 /a $exe.FullName

Write-Host "Mode: ERA Lab Connector $Version (send panels + server policy + UI)"
Get-ChildItem $binDir | Select-Object Name, Length | Format-Table
