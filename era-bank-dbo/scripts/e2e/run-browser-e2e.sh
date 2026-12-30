#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
NEXT_PORT="${DBO_E2E_NEXT_PORT:-23212}"
pids_on_ports() {
  lsof -ti:13211,3211 2>/dev/null || true
}
kill_stale() {
  pkill -f 'next-server' 2>/dev/null || true
  local p
  p="$(pids_on_ports)"
  if [[ -n "$p" ]]; then
    kill -9 $p 2>/dev/null || true
    sleep 1
  fi
}
kill_stale
REPO="$(cd "$ROOT/.." && pwd)"
# shellcheck source=/dev/null
source "$REPO/scripts/cloud/era-env.sh" build
cd "$ROOT"

ORG_A="${E2E_ORG_A:-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa}"
export NODE_ENV=test
if [ -z "${BANK_DBO_JWT_SECRET:-}" ]; then
  BANK_DBO_JWT_SECRET="$(openssl rand -hex 24)"
fi
export BANK_DBO_JWT_SECRET
export ERA_DEV_UNLOCK_ALL_MODULES=1
if [ -z "${BANK_CORE_SERVICE_TOKEN:-}" ]; then
  BANK_CORE_SERVICE_TOKEN="$(openssl rand -hex 16)"
fi
export BANK_CORE_SERVICE_TOKEN
export MOCK_BANK_CORE_PORT=4309
export ERA_BANK_CORE_URL="http://127.0.0.1:${MOCK_BANK_CORE_PORT}"
export NEST_PORT=13211
export DBO_NEST_PORT=13211
export DBO_FRONT_PORT=3211
export DBO_NEXT_URL="http://127.0.0.1:${NEXT_PORT}"
export E2E_ARTIFACT_DIR="${E2E_ARTIFACT_DIR:-/opt/cursor/artifacts}"
mkdir -p "$E2E_ARTIFACT_DIR"

db_base="${DATABASE_URL%%\?*}"
export DATABASE_URL="${db_base%/*}/era_bank_dbo_isolated_ci?schema=public"
npx prisma migrate deploy >/dev/null

if ! grep -q 'dbo-e2e-shared.local' /etc/hosts 2>/dev/null; then
  echo "127.0.0.1 dbo-e2e-shared.local" | sudo tee -a /etc/hosts >/dev/null
fi

if ! lsof -ti:4309 >/dev/null 2>&1; then
  node scripts/e2e/mock-bank-core.mjs &
  MOCK_PID=$!
  sleep 0.5
else
  MOCK_PID=""
fi

run_mode() {
  local mode="$1"
  export E2E_MODE="$mode"
  if [[ "$mode" == "DEDICATED" ]]; then
    export ERA_SATELLITE_ORGANIZATION_ID="$ORG_A"
  else
    unset ERA_SATELLITE_ORGANIZATION_ID || true
  fi
  node scripts/e2e/bootstrap-hostmaps.mjs
  npm run nest &
  NEST_PID=$!
  sleep 3
  export DBO_FRONT_URL="http://127.0.0.1:${DBO_FRONT_PORT}"
  npm run front &
  FRONT_PID=$!
  sleep 2
  node scripts/e2e/browser-login.mjs || { kill $NEST_PID $FRONT_PID 2>/dev/null; return 1; }
  kill $NEST_PID $FRONT_PID 2>/dev/null || true
  wait $NEST_PID $FRONT_PID 2>/dev/null || true
  kill_stale
}

run_mode DEDICATED
run_mode SHARED
kill $MOCK_PID 2>/dev/null || true
echo "browser e2e done"