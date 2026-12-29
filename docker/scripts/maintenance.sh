#!/usr/bin/env bash
# Toggle edge maintenance scopes and render Traefik overlay (no Traefik restart).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
STATE_PATH="${MAINTENANCE_STATE_PATH:-$ROOT/data/maintenance/state.json}"
export MAINTENANCE_STATE_PATH="$STATE_PATH"
export MAINTENANCE_OVERLAY_PATH="${MAINTENANCE_OVERLAY_PATH:-$ROOT/traefik/dynamic/maintenance-overlay.yml}"
export MAINTENANCE_TRAEFIK_DYNAMIC_PATH="${MAINTENANCE_TRAEFIK_DYNAMIC_PATH:-$ROOT/traefik/dynamic/dynamic.yml}"

usage() {
  cat <<'EOF'
Usage: maintenance.sh on|off <scope> [scope...]
       maintenance.sh status
       maintenance.sh render

Scopes: global clinic hotel fnb finance crm hr warehouse procurement

State file: MAINTENANCE_STATE_PATH (default data/maintenance/state.json)
Overlay is written atomically before state.json on toggle.

Prod: if host lacks built @era/contracts, use orchestrator container:
  docker exec era-orchestrator node /app/scripts/maintenance/render-maintenance-overlay.mjs
EOF
}

run_node_or_exec() {
  local script_name="$1"
  shift
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx era-orchestrator; then
    docker exec \
      -e ERA_CONTRACTS_MAINTENANCE_ENTRY=/packages/era-contracts/dist/maintenance/index.js \
      -e MAINTENANCE_TRAEFIK_DYNAMIC_PATH="${MAINTENANCE_TRAEFIK_DYNAMIC_PATH:-/traefik/dynamic/dynamic.yml}" \
      -e MAINTENANCE_STATE_PATH="${MAINTENANCE_STATE_PATH}" \
      -e MAINTENANCE_OVERLAY_PATH="${MAINTENANCE_OVERLAY_PATH}" \
      era-orchestrator node "/app/scripts/maintenance/${script_name}" "$@"
  else
    node "$ROOT/scripts/maintenance/${script_name}" "$@"
  fi
}

ensure_state() {
  mkdir -p "$(dirname "$STATE_PATH")"
  if [ ! -f "$STATE_PATH" ]; then
    node -e '
const fs = require("node:fs");
const path = process.argv[1];
const ids = ["global","clinic","hotel","fnb","finance","crm","hr","warehouse","procurement"];
const scopes = Object.fromEntries(ids.map((id) => [id, false]));
const doc = { scopes, message: { az: "", ru: "", en: "" }, estimatedEndAt: null };
fs.writeFileSync(path, JSON.stringify(doc, null, 2) + "\n");
' "$STATE_PATH"
  fi
}

cmd="${1:-}"
case "$cmd" in
  on|off)
    shift
    if [ $# -lt 1 ]; then usage >&2; exit 1; fi
    ensure_state
    run_node_or_exec toggle-maintenance-scopes.mjs "$cmd" "$@"
    ;;
  render)
    ensure_state
    run_node_or_exec render-maintenance-overlay.mjs
    ;;
  status)
    ensure_state
    cat "$STATE_PATH"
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