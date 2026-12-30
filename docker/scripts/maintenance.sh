#!/usr/bin/env bash
# Toggle edge maintenance scopes and render Traefik overlay (no Traefik restart).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HOST_STATE_PATH="${MAINTENANCE_STATE_PATH:-$ROOT/data/maintenance/state.json}"

# Paths inside era-orchestrator (must match docker-compose volume mounts).
CONTAINER_STATE_PATH="/data/maintenance/state.json"
CONTAINER_OVERLAY_PATH="/traefik/dynamic/maintenance-overlay.yml"
CONTAINER_DYNAMIC_PATH="/traefik/dynamic/dynamic.yml"

usage() {
  cat <<'EOF'
Usage: maintenance.sh on|off <scope> [scope...]
       maintenance.sh status
       maintenance.sh render

Scopes: global clinic hotel fnb finance crm hr warehouse procurement

Overlay is written atomically before state.json on toggle.

Rendering always runs inside the orchestrator image (docker exec or compose run)
so host Node does not need the yaml package or a local contracts build.

Env (host only): MAINTENANCE_STATE_PATH defaults to data/maintenance/state.json
EOF
}

orchestrator_running() {
  docker ps --format '{{.Names}}' 2>/dev/null | grep -qx era-orchestrator
}

run_in_orchestrator() {
  local script_name="$1"
  shift
  local -a exec_env=(
    -e "ERA_CONTRACTS_MAINTENANCE_ENTRY=/packages/era-contracts/dist/maintenance/index.js"
    -e "MAINTENANCE_STATE_PATH=${CONTAINER_STATE_PATH}"
    -e "MAINTENANCE_OVERLAY_PATH=${CONTAINER_OVERLAY_PATH}"
    -e "MAINTENANCE_TRAEFIK_DYNAMIC_PATH=${CONTAINER_DYNAMIC_PATH}"
  )
  if orchestrator_running; then
    docker exec "${exec_env[@]}" era-orchestrator \
      node "/app/scripts/maintenance/${script_name}" "$@"
    return
  fi
  if command -v docker >/dev/null 2>&1 && [ -f "$ROOT/docker-compose.yml" ]; then
    COMPOSE=(docker compose -f "$ROOT/docker-compose.yml")
    if [ -f "$ROOT/docker-compose.prod.yml" ]; then
      COMPOSE+=(-f "$ROOT/docker-compose.prod.yml")
    fi
    if [ -f "$ROOT/.env" ]; then
      COMPOSE+=(--env-file "$ROOT/.env")
    fi
    "${COMPOSE[@]}" run --rm -T \
      "${exec_env[@]}" \
      orchestrator node "/app/scripts/maintenance/${script_name}" "$@"
    return
  fi
  echo "maintenance.sh: start era-orchestrator or run from repo with docker compose available" >&2
  exit 1
}

ensure_state() {
  mkdir -p "$(dirname "$HOST_STATE_PATH")"
  if [ ! -f "$HOST_STATE_PATH" ]; then
    node -e '
const fs = require("node:fs");
const path = process.argv[1];
const ids = ["global","clinic","hotel","fnb","finance","crm","hr","warehouse","procurement"];
const scopes = Object.fromEntries(ids.map((id) => [id, false]));
const doc = { scopes, message: { az: "", ru: "", en: "" }, estimatedEndAt: null };
fs.writeFileSync(path, JSON.stringify(doc, null, 2) + "\n");
' "$HOST_STATE_PATH"
  fi
}

cmd="${1:-}"
case "$cmd" in
  on|off)
    shift
    if [ $# -lt 1 ]; then usage >&2; exit 1; fi
    ensure_state
    run_in_orchestrator toggle-maintenance-scopes.mjs "$cmd" "$@"
    ;;
  render)
    ensure_state
    run_in_orchestrator render-maintenance-overlay.mjs
    ;;
  status)
    ensure_state
    cat "$HOST_STATE_PATH"
    ;;
  -h|--help|help|"")
    usage
    ;;
  *)
    echo "Unknown command: $cmd" >&2
    usage >&2
    exit 1
    ;;
esac