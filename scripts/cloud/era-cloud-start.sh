#!/usr/bin/env bash
# Per-agent-run start (`start` in .cursor/environment.json): processes do not survive a Build snapshot.
# Never fail the agent start; problems go to the log and `era-cloud-db.sh status`.
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
mkdir -p "${ERA_CLOUD_HOME:-$HOME/.era-cloud}/log"
if bash "$here/era-cloud-db.sh" start >>"${ERA_CLOUD_HOME:-$HOME/.era-cloud}/log/start.log" 2>&1; then
  bash "$here/era-cloud-db.sh" status
else
  echo "era-cloud-start: DB/Redis start FAILED, see ${ERA_CLOUD_HOME:-$HOME/.era-cloud}/log/start.log" >&2
fi
exit 0
