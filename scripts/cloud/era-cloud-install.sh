#!/usr/bin/env bash
# Build-time install for the ERA cloud agent environment (`install` in .cursor/environment.json).
# Idempotent: safe on top of a previous Build. Runs from the repo root as the `ubuntu` user.
# Does NOT build apps (next build) - agents run scoped builds on demand.
#   ERA_CLOUD_APPS="era-clinic era-hotel-pms"   limit the app installs (default: all, see below)
set -uo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$here/era-env.sh" build
cd "$ERA_REPO_ROOT" || exit 1
LOG="$ERA_CLOUD_HOME/log"; mkdir -p "$LOG"
fail=0
step() { local id="$1"; shift; local t0=$SECONDS
  if "$@" >"$LOG/install-$id.log" 2>&1; then printf '  ok   %-28s %4ss\n' "$id" $((SECONDS-t0))
  else printf '  FAIL %-28s %4ss  (see %s)\n' "$id" $((SECONDS-t0)) "$LOG/install-$id.log"; tail -n 15 "$LOG/install-$id.log"; fail=1; fi; }
inside() { local d="$1"; shift; ( cd "$ERA_REPO_ROOT/$d" && "$@" ); }

echo "== era-cloud-install: node $(node -v), go $(go version | awk '{print $3}'), pwsh $(pwsh --version 2>/dev/null)"

# 0. Windows-only leftovers must not break npm on Linux (belt and braces; prompt P6 removes it from git).
if grep -q '^cache=[A-Za-z]:\\' era-finance-core/.npmrc 2>/dev/null; then
  echo "  warn: era-finance-core/.npmrc has a Windows cache= path; overriding for this install"
  export npm_config_cache="$HOME/.npm"
fi

# 1. root deps (Playwright, TypeScript, lint scripts) and shared packages in dependency order.
step root-npm-ci            inside . npm ci
step shared-packages        bash scripts/ci-build-packages.sh
# data-hub links @erafinance/database via file:, install + generate it first (as CI does).
step finance-database-prep  bash scripts/ci-prepare-finance-database.sh

# 2. cores + satellites, 2 in parallel (RAM-friendly). Each: npm ci, then Prisma client where the app has one.
install_app() {
  # "a+b" = install a, then b (b links a's workspace via file:, so they must never run concurrently).
  local spec="$1" d
  for d in ${spec//+/ }; do
    ( cd "$ERA_REPO_ROOT/$d" && npm ci ) || return 1
    case "$d" in
      era-orchestrator) ( cd "$ERA_REPO_ROOT/$d" && npm run db:generate ) || return 1 ;;
      era-finance-core|era-data-hub|era-bank-core) : ;;                  # postinstall generates
      *) if [ -f "$ERA_REPO_ROOT/$d/prisma/schema.prisma" ]; then ( cd "$ERA_REPO_ROOT/$d" && npx prisma generate ) || return 1; fi ;;
    esac
  done
}
export -f install_app; export ERA_REPO_ROOT
APPS="${ERA_CLOUD_APPS:-era-orchestrator era-finance-core+era-data-hub era-bank-core era-hotel-pms era-fnb-pos era-clinic era-retail-pos era-logistics era-construction era-crm era-auto-service era-wholesale era-bank era-bank-dbo}"
echo "== installing: $APPS"
if printf '%s\n' $APPS | xargs -P 2 -I{} bash -c 'if install_app {} >"'"$LOG"'/install-{}.log" 2>&1; then echo "  ok   {}"; else echo "  FAIL {}  (see '"$LOG"'/install-{}.log)"; tail -n 15 "'"$LOG"'/install-{}.log"; exit 1; fi'; then :; else fail=1; fi

# 2b. Finance API tests need @erafinance/api-contracts built (CI step "Prepare API test dependencies").
step finance-api-test-prep  bash -c '. scripts/cloud/era-env.sh finance; bash scripts/ci-prepare-finance-api-tests.sh'

# 3. Lab connector: frontend deps, Go modules, go:embed stub (frontend/dist is gitignored), Playwright browser match.
step lab-frontend-npm-ci    inside apps/era-lab-connector/frontend npm ci
step lab-go-mod-download    inside apps/era-lab-connector bash -c 'go mod download && mkdir -p frontend/dist && { [ -f frontend/dist/index.html ] || printf "<!doctype html><title>ci</title>\n" > frontend/dist/index.html; }'
want_pw="$(node -e "console.log(require('$ERA_REPO_ROOT/node_modules/@playwright/test/package.json').version)" 2>/dev/null || true)"
if [ -n "$want_pw" ] && [ "$want_pw" != "${PLAYWRIGHT_VERSION:-}" ]; then
  echo "  warn: repo @playwright/test=$want_pw but image has ${PLAYWRIGHT_VERSION:-?}; fetching matching Chromium"
  step playwright-browser   bash -c 'sudo -E env "PATH=$PATH" npx playwright install --with-deps chromium && sudo chmod -R a+rX "$PLAYWRIGHT_BROWSERS_PATH"'
fi

# 4. Test DB: init, start, create roles/DBs, apply EXISTING finance migrations, stop (state is baked into the Build disk).
step db-init-and-migrate    bash -c "'$here/era-cloud-db.sh' migrate-finance && '$here/era-cloud-db.sh' stop"

if [ "$fail" -eq 0 ]; then git rev-parse HEAD > "$ERA_CLOUD_HOME/install.ok" 2>/dev/null || date > "$ERA_CLOUD_HOME/install.ok"; echo "== install: OK"; else echo "== install: FAILED"; fi
exit "$fail"
