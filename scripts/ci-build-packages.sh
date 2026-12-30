#!/usr/bin/env bash
# Build shared workspace packages in dependency order (CI + local).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

build_pkg() {
  local dir="$1"
  local dist="packages/${dir}/dist"
  echo "==> install ${dir}"
  (cd "packages/${dir}" && npm ci)
  if [ "${ERA_CI_SKIP_PKG_BUILD_IF_CACHE_HIT:-}" = "true" ] && [ -d "${dist}" ]; then
    echo "==> skip build ${dir} (dist cache hit)"
    return 0
  fi
  echo "==> build ${dir}"
  (cd "packages/${dir}" && npm run build)
}

build_pkg era-contracts
build_pkg clinic-domain
build_pkg i18n-common
build_pkg era-storage
build_pkg era-fiscal
build_pkg satellite-kit
build_pkg ai-guardrails
(cd packages/ai-guardrails && npm test)
build_pkg ai-agent-memory
(cd packages/ai-agent-memory && npm test)
# CRM Nest/Next import @era/integrations-kit from dist (file: link).
build_pkg integrations-kit

echo "==> ci-build-packages: done"
