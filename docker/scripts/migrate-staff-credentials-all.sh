#!/usr/bin/env bash
# One-time staff credential cutover (orchestrator container; no host POSTGRES_PASSWORD).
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

echo "==> migrate-staff-credentials-all: orchestrator bundled cutover (offline)"
"${COMPOSE[@]}" run --rm --no-deps --entrypoint node orchestrator \
  /app/scripts/dist/migrate-staff-credentials-all.cjs

echo "==> migrate-staff-credentials-all: done"