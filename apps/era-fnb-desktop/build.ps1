# Build ERA F&B desktop (Wails v3), Windows GUI subsystem.
# Usage: .\build.ps1 [-Version 0.1.0]
param(
  [string]$Version = ""
)
$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $false

function Get-SourceVersion {
  $path = Join-Path $PSScriptRoot "internal\version\version.go"
  $text = Get-Content -LiteralPath $path -Raw
  $m = [regex]::Match($text, 'func Version\(\) string \{ return "([^"]+)" \}')
  if (-not $m.Success) { throw "Version() not found" }
  return $m.Groups[1].Value
}

$sourceVersion = Get-SourceVersion
if ([string]::IsNullOrWhiteSpace($Version)) { $Version = $sourceVersion }
elseif ($Version -ne $sourceVersion) { throw "requested $Version does not match $sourceVersion" }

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
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) { throw "$cmd is not on PATH" }
}

Write-Host "Building ERA F&B $Version"
Write-Host "Generating Wails bindings (typed events + Call.ByID on Windows)..."
wails3 generate bindings -ts -names ./...
if ($LASTEXITCODE -ne 0) { throw "wails3 generate bindings failed" }
Push-Location frontend
try {
  if (-not (Test-Path node_modules)) { npm install; if ($LASTEXITCODE -ne 0) { throw "npm install failed" } }
  node scripts/check-i18n.mjs
  if ($LASTEXITCODE -ne 0) { throw "check-i18n failed" }
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "frontend build failed" }
} finally { Pop-Location }

wails3 build
if ($LASTEXITCODE -ne 0) { throw "wails3 build failed" }
Set-Content -LiteralPath (Join-Path $PSScriptRoot "portable.flag") -Value "1`n" -Encoding utf8
$exe = Get-ChildItem -Path (Join-Path $PSScriptRoot "bin"), (Join-Path $PSScriptRoot "build\bin") -Filter "era-fnb-desktop.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $exe) { throw "exe not found" }
go run ../../packages/era-desktop-shell/go/cmd/verify-exe $exe.FullName $Version
if ($LASTEXITCODE -ne 0) { throw "verify-exe failed" }
Get-FileHash -LiteralPath $exe.FullName -Algorithm SHA256 | Out-File -FilePath ($exe.FullName + ".sha256") -Encoding utf8
Write-Host "OK $($exe.FullName)"
