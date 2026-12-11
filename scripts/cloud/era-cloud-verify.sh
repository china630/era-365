#!/usr/bin/env bash
# Acceptance check for the cloud environment. Prints PASS/FAIL per capability, never env values.
#   era-cloud-verify.sh            quick (~1-2 min): toolchain, DB/Redis, Prisma, jest, vitest, Go+GTK, Playwright launch, pwsh
#   era-cloud-verify.sh --ship     + `era-ship-prepush.mjs --quality-only` (needs prompt P1 CRLF fix to be PASS)
#   era-cloud-verify.sh --full     + finance unit/integration (CI flags) and mocked UI (lab connector)
set -uo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$here/era-env.sh" finance
cd "$ERA_REPO_ROOT" || exit 1
mode="${1:-}"; rc=0
chk() { local name="$1"; shift; local t0=$SECONDS out
  if out="$("$@" 2>&1)"; then printf 'PASS  %-34s %4ss\n' "$name" $((SECONDS-t0))
  else printf 'FAIL  %-34s %4ss\n' "$name" $((SECONDS-t0)); printf '%s\n' "$out" | tail -n 12 | sed 's/^/      /'; rc=1; fi; }

# Non-fatal check: era-ship.ps1 is only needed for human ship flows; cloud agents never run -Publish*.
warn() { local name="$1"; shift; local t0=$SECONDS out
  if out="$("$@" 2>&1)"; then printf 'PASS  %-34s %4ss\n' "$name" $((SECONDS-t0))
  else printf 'WARN  %-34s %4ss (non-fatal)\n' "$name" $((SECONDS-t0)); printf '%s\n' "$out" | tail -n 4 | sed 's/^/      /'; fi; }

bash "$here/era-cloud-db.sh" start >/dev/null 2>&1 || true
chk node22            bash -c 'node -v | grep -q "^v22\."'
# Quote the name: an unquoted >= is a shell redirect and writes a file named =1.26.
chk 'go>=1.26'        bash -c 'go version | awk "{print \$3}" | sed "s/go//" | awk -F. "{exit !(\$1>1 || (\$1==1 && \$2>=26))}"'
warn pwsh7             bash -c 'pwsh -NoProfile -Command "\$PSVersionTable.PSVersion.Major" | grep -q "^7"'
chk gtk4+webkit6      pkg-config --exists gtk4 webkitgtk-6.0
chk postgres16        bash -c 'psql -X "${DATABASE_URL%%\?*}" -tAc "select current_setting('"'"'server_version_num'"'"')::int/10000" | grep -q "^16$"'
chk redis7            bash -c 'redis-cli -h 127.0.0.1 -p "$ERA_REDIS_PORT" info server | grep -q "^redis_version:7\."'
chk finance-migrations bash -c 'cd era-finance-core && npm exec -w @erafinance/database -- prisma migrate status 2>&1 | grep -qi "up to date"'
chk orchestrator-jest bash -c '. scripts/cloud/era-env.sh none; cd era-orchestrator && npm run test:api -- --maxWorkers=2'
chk clinic-jest       bash -c '. scripts/cloud/era-env.sh none; cd era-clinic && npx prisma generate >/dev/null && npm test -- --maxWorkers=2'
chk lab-vitest        bash -c 'cd apps/era-lab-connector/frontend && npm test'
chk lab-go-vet+test   bash -c 'cd apps/era-lab-connector && go vet ./... && go test ./internal/... -p 2 -parallel 2'
chk playwright-launch bash -c 'node -e "require(\"playwright\").chromium.launch().then(b=>b.close()).then(()=>process.exit(0)).catch(e=>{console.error(e.message);process.exit(1)})"'
warn ship-list-scopes  bash -c 'pwsh -NoProfile -File .cursor/skills/era-git-ship/scripts/era-ship.ps1 -ListScopes'
chk hooks-matchers    node --test scripts/__tests__/hooks-matchers.spec.mjs

if [ "$mode" = "--ship" ] || [ "$mode" = "--full" ]; then
  chk prepush-quality bash -c 'node scripts/era-ship-prepush.mjs --quality-only'
fi
if [ "$mode" = "--full" ]; then
  chk finance-unit  bash -c 'cd era-finance-core && TZ=UTC npm run test -w @erafinance/api -- --testPathPattern=src/ --testPathIgnorePatterns=e2e-spec --ci --forceExit --maxWorkers=2 --testTimeout=120000'
  chk finance-integ bash -c 'cd era-finance-core && npm run test:integration -w @erafinance/api -- --ci --maxWorkers=2'
  chk mocked-ui-lab bash -c 'VITE_MOCK=1 npm run qa:ui -- --project=lab-connector --project=lab-connector-1024'
fi
[ "$rc" -eq 0 ] && echo "== cloud env: ALL PASS" || echo "== cloud env: FAILURES above"
exit "$rc"
