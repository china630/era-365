#!/usr/bin/env bash
# Toggle edge maintenance scopes and render Traefik overlay (no Traefik restart).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
STATE_PATH="${MAINTENANCE_STATE_PATH:-$ROOT/data/maintenance/state.json}"
OVERLAY_PATH="${MAINTENANCE_OVERLAY_PATH:-$ROOT/traefik/dynamic/maintenance-overlay.yml}"

usage() {
  cat <<'EOF'
Usage: maintenance.sh on|off <scope> [scope...]
       maintenance.sh status
       maintenance.sh render

Scopes: global clinic hotel fnb finance crm hr warehouse procurement

State file: MAINTENANCE_STATE_PATH (default data/maintenance/state.json)
EOF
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

toggle_scopes() {
  local mode="$1"
  shift
  ensure_state
  node -e '
const fs = require("node:fs");
const [path, mode, ...scopesArg] = process.argv.slice(1);
const allowed = new Set(["global","clinic","hotel","fnb","finance","crm","hr","warehouse","procurement"]);
for (const s of scopesArg) {
  if (!allowed.has(s)) {
    console.error("Unknown scope:", s);
    process.exit(1);
  }
}
const doc = JSON.parse(fs.readFileSync(path, "utf8"));
for (const s of scopesArg) doc.scopes[s] = mode === "on";
doc.updatedAt = new Date().toISOString();
fs.writeFileSync(path, JSON.stringify(doc, null, 2) + "\n");
' "$STATE_PATH" "$mode" "$@"
}

render_overlay() {
  ensure_state
  (cd "$ROOT" && npx --yes tsx scripts/maintenance/render-traefik-overlay.ts "$STATE_PATH")
}

cmd="${1:-}"
case "$cmd" in
  on|off)
    shift
    if [ $# -lt 1 ]; then usage >&2; exit 1; fi
    toggle_scopes "$cmd" "$@"
    render_overlay
    ;;
  render)
    render_overlay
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