#!/usr/bin/env bash
# Source me:  source scripts/cloud/era-env.sh [finance|build|clinic|none]
# Cloud-agent test environment. Only TEST-ONLY values generated inside this VM
# (never prod, never printed). Names mirror .env.ci.example / ci.yml.
#
# Overridable (used by validation runs): ERA_CLOUD_HOME, ERA_PG_PORT, ERA_REDIS_PORT.

_era_env_src="${BASH_SOURCE[0]:-$0}"
export ERA_REPO_ROOT="${ERA_REPO_ROOT:-$(cd "$(dirname "$_era_env_src")/../.." && pwd)}"
export ERA_CLOUD_HOME="${ERA_CLOUD_HOME:-$HOME/.era-cloud}"
export ERA_PG_PORT="${ERA_PG_PORT:-5432}"
export ERA_REDIS_PORT="${ERA_REDIS_PORT:-6379}"
export ERA_PG_SOCKDIR="$ERA_CLOUD_HOME/run"

# PATH: Postgres 16 server binaries (Ubuntu keeps them off PATH) + Go.
for _d in /usr/lib/postgresql/*/bin; do [ -d "$_d" ] && export PATH="$_d:$PATH"; done
[ -d /usr/local/go/bin ] && export PATH="/usr/local/go/bin:$HOME/go/bin:$PATH"

# Generate the test-only env file once per VM image (kept at 0600 outside the repo).
_era_gen() { openssl rand -hex "${1:-24}"; }
if [ ! -f "$ERA_CLOUD_HOME/env" ]; then
  mkdir -p "$ERA_CLOUD_HOME"; chmod 700 "$ERA_CLOUD_HOME"
  umask 077
  cat > "$ERA_CLOUD_HOME/env" <<ENVFILE
ERA_CLOUD_DB_PASSWORD=$(_era_gen 16)
ERA_JWT_SECRET=$(_era_gen 24)
JWT_REFRESH_SECRET=$(_era_gen 24)
PII_ENCRYPTION_KEY=$(_era_gen 16)
PII_BLIND_INDEX_KEY=$(_era_gen 16)
AUDIT_HASH_SECRET=$(_era_gen 20)
ERA_SSO_SHARED_SECRET=$(_era_gen 20)
CONTROL_PLANE_SERVICE_TOKEN=$(_era_gen 16)
SATELLITE_EVENT_SERVICE_TOKEN=$(_era_gen 16)
DATA_HUB_SERVICE_TOKEN=$(_era_gen 16)
ENVFILE
  umask 022
fi
# Only the DB password is exported globally. App secrets are exported by era_profile for the profiles that
# need them: exporting them everywhere breaks tests that assert "key missing" (e.g. orchestrator pii-crypto spec).
_era_load() { local k="$1"; export "$k=$(sed -n "s/^$k=//p" "$ERA_CLOUD_HOME/env" | head -1)"; }
_era_load ERA_CLOUD_DB_PASSWORD
_ERA_FINANCE_KEYS="ERA_JWT_SECRET JWT_REFRESH_SECRET PII_ENCRYPTION_KEY PII_BLIND_INDEX_KEY AUDIT_HASH_SECRET"
_ERA_SATELLITE_KEYS="ERA_SSO_SHARED_SECRET CONTROL_PLANE_SERVICE_TOKEN SATELLITE_EVENT_SERVICE_TOKEN"

# Profiles = the DATABASE_URL / extras each CI job uses (ci.yml, qa-pr.yml).
era_profile() {
  local p="${1:-finance}" pw="$ERA_CLOUD_DB_PASSWORD" h="127.0.0.1:$ERA_PG_PORT" k
  for k in $_ERA_FINANCE_KEYS $_ERA_SATELLITE_KEYS; do unset "$k"; done
  case "$p" in
    finance) for k in $_ERA_FINANCE_KEYS; do _era_load "$k"; done
             export DATABASE_URL="postgresql://erafinance:$pw@$h/erafinance?schema=public"
             export REDIS_URL="redis://127.0.0.1:$ERA_REDIS_PORT" NODE_ENV=test TZ=UTC ;;
    build)   export DATABASE_URL="postgresql://build:$pw@$h/build?schema=public" ;;   # data-hub, bank-core, prisma generate
    clinic)  for k in $_ERA_SATELLITE_KEYS; do _era_load "$k"; done
             export DATABASE_URL="postgresql://era:$pw@$h/era_clinic_ci?schema=public"
             export CONTROL_PLANE_URL="http://127.0.0.1:4000" ;;                       # mocked UI e2e (clinic)
    none)    unset DATABASE_URL REDIS_URL ;;
    *) echo "era_profile: unknown profile '$p' (finance|build|clinic|none)" >&2; return 2 ;;
  esac
  export ERA_PROFILE="$p"
}
era_profile "${1:-build}" >/dev/null   # default: harmless `build` URL so `prisma generate` never fails
unset _era_env_src _d
