#!/usr/bin/env bash
# Local test Postgres + Redis for cloud agents (no systemd, no Docker, no sudo).
#   era-cloud-db.sh init | start | stop | status | bootstrap | migrate-finance | reset-finance
# Data lives in $ERA_CLOUD_HOME (persisted in the Build snapshot). Test credentials only.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=era-env.sh
. "$here/era-env.sh" none

PGDATA="$ERA_CLOUD_HOME/pg/data"
LOG="$ERA_CLOUD_HOME/log"; mkdir -p "$LOG" "$ERA_PG_SOCKDIR" "$ERA_CLOUD_HOME/redis"
psql_admin() { psql -X -q -h "$ERA_PG_SOCKDIR" -p "$ERA_PG_PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 "$@"; }

pg_running() { pg_ctl -D "$PGDATA" status >/dev/null 2>&1; }
redis_running() { redis-cli -h 127.0.0.1 -p "$ERA_REDIS_PORT" ping 2>/dev/null | grep -q PONG; }

cmd_init() {
  [ -s "$PGDATA/PG_VERSION" ] && { echo "pg: already initialised"; return 0; }
  mkdir -p "$PGDATA"; chmod 700 "$PGDATA"
  pw="$(mktemp)"; printf '%s' "$ERA_CLOUD_DB_PASSWORD" > "$pw"
  initdb -D "$PGDATA" -U postgres --auth-local=trust --auth-host=scram-sha-256 --pwfile="$pw" -E UTF8 --locale=C.UTF-8 >"$LOG/initdb.log" 2>&1
  rm -f "$pw"
  echo "pg: initialised ($(cat "$PGDATA/PG_VERSION"))"
}

cmd_start() {
  cmd_init
  if ! pg_running; then
    pg_ctl -D "$PGDATA" -w -t 60 -l "$LOG/postgres.log" \
      -o "-p $ERA_PG_PORT -k $ERA_PG_SOCKDIR -c listen_addresses=127.0.0.1 -c fsync=off -c synchronous_commit=off -c full_page_writes=off -c max_connections=300" start >/dev/null
  fi
  if ! redis_running; then
    redis-server --daemonize yes --bind 127.0.0.1 --port "$ERA_REDIS_PORT" --save '' --appendonly no \
      --dir "$ERA_CLOUD_HOME/redis" --logfile "$LOG/redis.log" >/dev/null
    for _ in $(seq 1 20); do redis_running && break; sleep 0.25; done
  fi
  cmd_bootstrap
  echo "pg: up on 127.0.0.1:$ERA_PG_PORT; redis: up on 127.0.0.1:$ERA_REDIS_PORT"
}

cmd_stop() {
  pg_running && pg_ctl -D "$PGDATA" -m fast -w stop >/dev/null || true
  redis_running && redis-cli -h 127.0.0.1 -p "$ERA_REDIS_PORT" shutdown nosave >/dev/null 2>&1 || true
}

cmd_status() {
  pg_running && echo "pg: up" || echo "pg: DOWN"
  redis_running && echo "redis: up" || echo "redis: DOWN"
}

# Roles + databases mirror CI (erafinance/erafinance, build/build, era/era_*) and
# docker/postgres/init-databases.sql. Superuser like the CI postgres service user.
cmd_bootstrap() {
  local pw="$ERA_CLOUD_DB_PASSWORD" r
  for r in erafinance build era; do
    psql_admin -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='$r') THEN CREATE ROLE $r LOGIN SUPERUSER PASSWORD '$pw'; ELSE ALTER ROLE $r PASSWORD '$pw'; END IF; END \$\$;"
  done
  mk() { psql_admin -tAc "SELECT 1 FROM pg_database WHERE datname='$1'" | grep -q 1 || psql_admin -c "CREATE DATABASE $1 OWNER $2"; }
  mk erafinance erafinance
  mk build build
  mk era_clinic_ci era
  # Every database the local compose stack creates (docker/postgres/init-databases.sql).
  local db
  if [ -f "$ERA_REPO_ROOT/docker/postgres/init-databases.sql" ]; then
    for db in $(sed -n 's/^CREATE DATABASE \([a-z0-9_]*\);.*/\1/p' "$ERA_REPO_ROOT/docker/postgres/init-databases.sql"); do mk "$db" era; done
  fi
}

# Applies the repo's EXISTING migrations to the local test DB (deploy only; never creates/edits migrations).
cmd_migrate_finance() {
  cmd_start >/dev/null
  . "$here/era-env.sh" finance
  ( cd "$ERA_REPO_ROOT/era-finance-core" && npm run db:migrate:deploy )
}

# Wipes ONLY the local finance test DB, then re-applies migrations (no `prisma migrate reset`).
cmd_reset_finance() {
  cmd_start >/dev/null
  psql_admin -c "DROP DATABASE IF EXISTS erafinance WITH (FORCE)" -c "CREATE DATABASE erafinance OWNER erafinance"
  cmd_migrate_finance
}

case "${1:-}" in
  init) cmd_init ;; start) cmd_start ;; stop) cmd_stop ;; status) cmd_status ;;
  bootstrap) cmd_start >/dev/null ;;
  migrate-finance) cmd_migrate_finance ;; reset-finance) cmd_reset_finance ;;
  *) echo "usage: $0 init|start|stop|status|bootstrap|migrate-finance|reset-finance" >&2; exit 2 ;;
esac
