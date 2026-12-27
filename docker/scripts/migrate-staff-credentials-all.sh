#!/usr/bin/env bash
# One-time staff credential cutover for all industry satellites (after Prisma migrate-all).
# Preflights every satellite with --dry-run, then --apply. Fails deploy on any error.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
COMPOSE_BASE="${COMPOSE_BASE:-docker-compose.yml}"
ENV_FILE="${ENV_FILE:-.env}"
if [[ "$COMPOSE_FILE" == "docker-compose.prod.yml" ]]; then
  COMPOSE_ARGS=(-f "$COMPOSE_BASE" -f "$COMPOSE_FILE")
else
  COMPOSE_ARGS=(-f "$COMPOSE_FILE")
fi
if [[ -f "$ENV_FILE" ]]; then
  COMPOSE=(docker compose "${COMPOSE_ARGS[@]}" --env-file "$ENV_FILE")
else
  COMPOSE=(docker compose "${COMPOSE_ARGS[@]}")
fi

if [[ "${STAFF_MIGRATE_SKIP:-}" == "1" ]]; then
  echo "==> migrate-staff-credentials-all: SKIPPED (STAFF_MIGRATE_SKIP=1)"
  exit 0
fi

PGUSER="${POSTGRES_USER:-era}"
PGPASS="${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is required}"
PGHOST="${POSTGRES_HOST:-postgres}"
ORCH_DB="${ORCHESTRATOR_DB:-era_orchestrator}"

orch_database_url() {
  echo "postgresql://${PGUSER}:${PGPASS}@${PGHOST}:5432/${ORCH_DB}?schema=public"
}

sat_database_url() {
  local db_name="$1"
  echo "postgresql://${PGUSER}:${PGPASS}@${PGHOST}:5432/${db_name}?schema=public"
}

# satelliteKey:postgres_db_name pairs (finance excluded — separate User model / cutover)
SPECS=(
  "industry_hotel_pms:${HOTEL_DB:-era_hotel_pms}"
  "industry_fnb_pos:${FNB_POS_DB:-era_fnb_pos}"
  "industry_clinic:${CLINIC_DB:-era_clinic}"
  "industry_retail:${RETAIL_POS_DB:-era_retail_pos}"
  "industry_logistics:${LOGISTICS_DB:-era_logistics}"
  "industry_construction:${CONSTRUCTION_DB:-era_construction}"
  "industry_crm:${CRM_DB:-era_crm}"
  "industry_auto_service:${AUTO_SERVICE_DB:-era_auto_service}"
  "industry_wholesale:${WHOLESALE_DB:-era_wholesale}"
  "industry_banking:${BANK_SATELLITE_DB:-era_bank}"
)

run_staff_migrate() {
  local mode="$1"
  local sat_key="$2"
  local sat_db="$3"
  "${COMPOSE[@]}" run --rm --no-deps --entrypoint sh orchestrator -lc \
    "cd /app && DATABASE_URL='$(orch_database_url)' STAFF_MIGRATE_SATELLITE_KEY='${sat_key}' STAFF_MIGRATE_SATELLITE_DATABASE_URL='$(sat_database_url "${sat_db}")' npx tsx scripts/migrate-staff-credentials-from-satellites.ts ${mode}"
}

echo "==> migrate-staff-credentials-all: preflight dry-run (all satellites)"
for entry in "${SPECS[@]}"; do
  sat_key="${entry%%:*}"
  sat_db="${entry#*:}"
  echo "    dry-run ${sat_key} (${sat_db})"
  run_staff_migrate --dry-run "$sat_key" "$sat_db"
done

echo "==> migrate-staff-credentials-all: apply"
for entry in "${SPECS[@]}"; do
  sat_key="${entry%%:*}"
  sat_db="${entry#*:}"
  echo "    apply ${sat_key} (${sat_db})"
  run_staff_migrate --apply "$sat_key" "$sat_db"
done

echo "==> migrate-staff-credentials-all: done"