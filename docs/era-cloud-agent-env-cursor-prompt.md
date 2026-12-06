# ERA: облачное окружение Cursor agents, способное заменить ПК (гибридная модель)

> Для Cursor. Исполни целиком, **без коммитов** (`git add` / `git update-index --chmod` разрешены, `commit/push/branch/stash/reset` — нет). Чат по-русски; код, комментарии, repo-доки — по-английски.
> Цель: облачный агент Cursor (Ultra) на `china630/era-ecosystem` должен уметь всё, что умеет ПК Чингиза: `npm ci`, Prisma generate и миграции на локальный Postgres, Redis, jest/vitest по пакетам, Go-тесты коннектора (GTK4/WebKitGTK), Playwright с Linux-снапшотами, lint/typecheck, prepush-гейты (`era-ship-prepush.mjs`, `era-ship.ps1` в pwsh). Чингиз будет вести разработку с планшета, по закреплённому агенту на сателлит.
> Это **отдельный** промпт. Карточки сателлитов и проверка скоупа — соседний `era-satellite-maps-cursor-prompt.md`; их здесь не делай. Секреты-скраб (`era-secrets-scrub-cursor-prompt.md`) и `era-full-test-fixes-cursor-prompt.md` выполняются раньше или параллельно, не дублируй их (см. §0).

## 0. Что уже сделано другими промптами / что проверено

Файлы ниже уже **проверены на реальном Ubuntu 24.04** (песочница-chroot на сервере Мики, `dev` = `fb054d104`): системный слой, полная установка всех приложений за ~3.5 мин (холодный кэш) и ~2.5 мин (повторный запуск, идемпотентность подтверждена), Postgres 16.15 + Redis 7.0.15 запускаются без root/systemd, finance migrate deploy проходит, orchestrator 559 jest, clinic jest, lab-connector vitest + `go vet` + `go test ./internal/...` (GTK 4.14 / WebKitGTK 6.0 из apt), Playwright Chromium стартует. Не переписывай их «по вкусу»; правь только то, что ломается на твоей проверке, и опиши в отчёте.

Зависимости от `era-full-test-fixes-cursor-prompt.md` (проверь, сделано ли; **не дублируй**):
| Тема | Там | Что здесь |
|---|---|---|
| CRLF в индексе → prepush на Linux всегда FAIL (П1) | П1 | если не сделано — `era-cloud-verify.sh --ship` будет FAIL; отметь в отчёте, не чини второй раз |
| `snapshotPathTemplate` без `{platform}` (П3) | П3 | облако генерирует и сравнивает `snapshots/<app>/linux/`; если П3 не сделан — отметь зависимость |
| `era-finance-core/.npmrc:2` `cache=D:\...` (П6) | П6 | `era-cloud-install.sh` уже обходит его переменной `npm_config_cache`; после П6 ветка не срабатывает |
| `ci-build-packages.sh` без бита +x (П4) | П4 | скрипты окружения вызываются через `bash`, бит не нужен |

Не использовать и не копировать: удалённая ветка `origin/cursor/setup-dev-environment-cb90` (старый облачный сетап: Postgres 16 с dev-паролем, **в `AGENTS.md` открытым текстом логин и пароль суперадмина**). Ни строки из неё не переносить; ветку удалит DevOps (Дика) вместе со скрабом.

## 1. Правила

- Без коммитов. `.env*` не открывать и не печатать. В файлах окружения **только имена переменных**; все тестовые значения генерируются в VM (`openssl rand`) и лежат вне репозитория (`~/.era-cloud/env`, 0600).
- Миграции только create-only; `scripts/cloud/era-cloud-db.sh` лишь применяет существующие (`migrate deploy`) в **локальную** тестовую БД.
- Без хардкода клиента. Прод-секретов, deploy-ключей, `ENV_FILE`, адресов серверов в облаке нет и быть не должно.
- ПК: максимум 2 воркера, без Docker, БД, `next build`. Облачные файлы на ПК **не запускать**; на ПК проверяй только синтаксис (`node --check`, `bash -n` если есть Git Bash, JSON, линтеры `npm run lint:cursor-rules`, `node --test scripts/__tests__/hooks-matchers.spec.mjs`). Остальное — `NOT RUN: cloud-only`, Мика перепрогонит.

## 2. Что сделать

### П1. Добавить файлы (содержимое ниже, дословно)
`.cursor/environment.json`, `.cursor/Dockerfile`, `.cursor/cloud/provision-system.sh`, `scripts/cloud/{era-env.sh,era-cloud-db.sh,era-cloud-install.sh,era-cloud-start.sh,era-cloud-verify.sh}`. Для `*.sh`: LF (уже гарантирует `.gitattributes`), `git update-index --add --chmod=+x` (индекс, не коммит). `environment.json` содержит комментарии: схема `https://cursor.com/schemas/environment.schema.json` их допускает (`allowComments: true`), но убедись, что `npm run lint:cursor-rules`/другие JSON-линтеры репозитория не падают на `.cursor/environment.json`.

### П2. Hooks: режим облака (`ERA_CLOUD_AGENT=1`)
Облачные агенты **выполняют** `.cursor/hooks.json` проекта. Сейчас `before-shell.mjs` отвечает `ask` на `git commit`, `docker`, `git stash` и на `--maxWorkers>2`: в облаке отвечать некому, агент встанет. Примени патч ниже к `.cursor/hooks/before-shell.mjs` и допиши тесты в `scripts/__tests__/hooks-matchers.spec.mjs` (расширь импорт `pushTouchesProtectedRef`). Поведение на ПК (без `ERA_CLOUD_AGENT`) **не меняется** — это проверяют тесты. Проверено: 11/11 тестов проходят.

### П3. Правила и AGENTS.md
- Создай `AGENTS.md` в корне (содержимое ниже; в нём **нет** логинов/паролей).
- Создай `.cursor/rules/02-era-cloud-agent.mdc` (содержимое ниже). Он `alwaysApply`, но действует только при `ERA_CLOUD_AGENT=1`. Префикс `02-` не входит в лимит 150 строк для `00-/01-`; убедись, что `npm run lint:cursor-rules` зелёный (ссылки на пути, лимит 120 строк, дубли описаний).
- Правило и AGENTS.md ссылаются на `docs/agent-cards/<id>.md` (создаёт соседний промпт). Если `lint:cursor-rules` ругается на несуществующий путь с плейсхолдером — убери обратные кавычки вокруг плейсхолдера или выполни соседний промпт первым; не отключай проверку.
- В `00-era-core.mdc` (раздел «Never») **не править**: правила ПК остаются; облачный оверлей ослабляет их только по маркеру.
- `docs/DOC_UPKEEP_MAP.md`: строка «change to cloud environment (`.cursor/Dockerfile`, `scripts/cloud/*`) → run `scripts/cloud/era-cloud-verify.sh` in a cloud agent and update `AGENTS.md`».

### П4. Root `package.json` (скрипты-обёртки, без зависимостей)
`"cloud:verify": "bash scripts/cloud/era-cloud-verify.sh"`, `"cloud:db": "bash scripts/cloud/era-cloud-db.sh"`. Больше ничего.

### П5. Windows-only блокеры вне чужих промптов
Найдено аудитом; сделай минимально:
- `package.json:37` `backup:legal-entities` запускает `powershell …` (на Linux его нет, данные на `D:\ERA-BACKUP`). Не менять поведение на ПК; в `AGENTS.md` это уже в «Known quirks». Ничего не править, если нет простого способа.
- `apps/clinic-nurse-cover/app/build/**` — **459 отслеживаемых файлов Android-сборки** с путями `D:\My Projects\…` и `D:\.gradle\…`. Не относится к облаку, но шумит в поиске и diff. Не трогай; занеси в отчёт как находку (убрать из индекса и в `.gitignore` — решение Чингиза).
- `apps/clinic-nurse-app/android/app/debug.keystore` отслеживается в git: это стандартный debug-keystore Android, но проверь, что это именно он, и занеси в отчёт для скраба.
- Playwright `e2e/mocked/playwright.config.ts` уже имеет ветку `win32`/Linux для Vite; ничего не менять.

### П6. Что остаётся DevOps (Дика), **не делай**
Продвижение `.cursor/environment.json` в `master` (сборки берут конфиг из **ветки по умолчанию**, у репозитория это `master`), GitHub App Cursor с read-write на репозиторий, шаг CI «docker build .cursor/Dockerfile» (страховка от поломки образа), приватность репозитория, лимиты Actions под PR от облачных агентов. Перечисли это в отчёте одним списком.

## 3. Файлы (дословно)

### `.cursor/environment.json`

````jsonc
{
  // ERA ecosystem - Cursor cloud agent environment (managed Cloud Agents only).
  // Schema: https://cursor.com/schemas/environment.schema.json
  // NOTE: Builds read this file from the repo's DEFAULT branch (master). Until it is promoted
  // dev -> master, create the environment in the Cloud Agents dashboard pointing at this file.
  "name": "era-ecosystem",
  "user": "ubuntu",

  // Paths in `build` are relative to .cursor/; context omitted = .cursor (so the Dockerfile can COPY cloud/*).
  "build": {
    "dockerfile": "Dockerfile"
  },

  // Runs during a Build (idempotent): npm ci for every app, Prisma generate, Go modules,
  // Postgres 16 init + existing finance migrations applied to the LOCAL test DB. No app builds.
  "install": "bash scripts/cloud/era-cloud-install.sh",

  // Runs at the start of every agent run (processes do not survive snapshots): Postgres + Redis, local only.
  "start": "bash scripts/cloud/era-cloud-start.sh",

  // Ports a preview of a running app may use (docs/ECOSYSTEM_URLS.md). Nothing is started automatically.
  "ports": [
    { "name": "orchestrator web", "port": 3000 },
    { "name": "orchestrator api", "port": 4000 },
    { "name": "finance web", "port": 3100 },
    { "name": "finance api", "port": 4100 },
    { "name": "hotel-pms", "port": 3201 },
    { "name": "clinic", "port": 3203 },
    { "name": "lab-connector mock UI (vite)", "port": 9245 }
  ],

  "enable_testing": true
}
````

### `.cursor/Dockerfile`

````dockerfile
# ERA ecosystem: Cursor cloud agent image. Ubuntu 24.04 = same distro as GitHub `ubuntu-latest`
# (matters for Playwright screenshot baselines). Project files are NOT copied: the platform
# checks out the repo; only the provisioning script is copied (context = .cursor).
FROM ubuntu:24.04

ARG NODE_VERSION=22.23.5
ARG GO_VERSION=1.27.3
ARG PWSH_VERSION=7.7.0
ARG PWSH_SHA256=c89d9c682d2c403dfe726f3df948e359675235a5bd6fab535776de69729ca0cb
ARG PLAYWRIGHT_VERSION=1.61.1

ENV NODE_VERSION=${NODE_VERSION} GO_VERSION=${GO_VERSION} PWSH_VERSION=${PWSH_VERSION} PWSH_SHA256=${PWSH_SHA256} \
    PLAYWRIGHT_VERSION=${PLAYWRIGHT_VERSION} \
    PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers \
    DEBIAN_FRONTEND=noninteractive

COPY cloud/provision-system.sh /tmp/provision-system.sh
RUN bash /tmp/provision-system.sh && rm -f /tmp/provision-system.sh

# Non-secret runtime constants. ERA_CLOUD_AGENT=1 is the marker the repo rules/hooks key on.
ENV ERA_CLOUD_AGENT=1 \
    LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 \
    TZ=UTC \
    CI=true \
    NEXT_TELEMETRY_DISABLED=1 \
    npm_config_fund=false npm_config_audit=false npm_config_update_notifier=false \
    PATH=/usr/lib/postgresql/16/bin:/usr/local/go/bin:/home/ubuntu/go/bin:${PATH}

USER ubuntu
WORKDIR /home/ubuntu
````

### `.cursor/cloud/provision-system.sh`

````bash
#!/usr/bin/env bash
# ERA cloud agent: system layer (runs as root inside `docker build`, see .cursor/Dockerfile).
# Idempotent. Versions come from env (Dockerfile ARG -> ENV) with the defaults below.
# Pins mirror: ci.yml (Node 22, Postgres 16, Redis 7), apps/era-lab-connector/go.mod (go >= 1.26),
# package-lock (@playwright/test), box validation 2026-12-06 (Node 22.23.5, Go 1.27.3, pwsh 7.7.0).
set -euxo pipefail

NODE_VERSION="${NODE_VERSION:-22.23.5}"
GO_VERSION="${GO_VERSION:-1.27.3}"
PWSH_VERSION="${PWSH_VERSION:-7.7.0}"
# sha256 of powershell-${PWSH_VERSION}-linux-x64.tar.gz. Empty => taken from the GitHub release asset digest.
PWSH_SHA256="${PWSH_SHA256-c89d9c682d2c403dfe726f3df948e359675235a5bd6fab535776de69729ca0cb}"
PLAYWRIGHT_VERSION="${PLAYWRIGHT_VERSION:-1.61.1}"
PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-/opt/pw-browsers}"
export DEBIAN_FRONTEND=noninteractive

# --- no services may auto-start inside the image build ---------------------------------
printf '#!/bin/sh\nexit 101\n' > /usr/sbin/policy-rc.d && chmod +x /usr/sbin/policy-rc.d
mkdir -p /etc/postgresql-common
printf 'create_main_cluster = false\n' > /etc/postgresql-common/createcluster.conf

# --- apt layer --------------------------------------------------------------------------
apt-get update
apt-get install -y --no-install-recommends \
  ca-certificates curl wget gnupg git openssh-client sudo xz-utils unzip zip jq tmux ripgrep \
  procps lsof less vim-tiny openssl tzdata locales \
  build-essential pkg-config python3 python3-venv \
  libicu74 libssl3t64 zlib1g \
  libgtk-4-dev libwebkitgtk-6.0-dev \
  postgresql-16 postgresql-client-16 postgresql-contrib \
  redis-server redis-tools \
  fonts-liberation fonts-noto-core fonts-noto-color-emoji
locale-gen en_US.UTF-8
rm -rf /var/lib/apt/lists/*

# --- Node (official tarball, sha256 verified) ------------------------------------------
if ! command -v node >/dev/null || [ "$(node -v)" != "v${NODE_VERSION}" ]; then
  cd /tmp
  curl -fsSLO "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz"
  curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/SHASUMS256.txt" | grep " node-v${NODE_VERSION}-linux-x64.tar.xz\$" | sha256sum -c -
  tar -xJf "node-v${NODE_VERSION}-linux-x64.tar.xz" -C /usr/local --strip-components=1 --no-same-owner
  rm -f "node-v${NODE_VERSION}-linux-x64.tar.xz"
fi

# --- Go (official tarball, sha256 from go.dev json) ------------------------------------
if [ ! -x /usr/local/go/bin/go ] || ! /usr/local/go/bin/go version | grep -q "go${GO_VERSION} "; then
  cd /tmp
  GO_TGZ="go${GO_VERSION}.linux-amd64.tar.gz"
  GO_SHA="$(curl -fsSL 'https://go.dev/dl/?mode=json&include=all' | jq -r --arg f "$GO_TGZ" '.[].files[] | select(.filename==$f) | .sha256' | head -1)"
  [ -n "$GO_SHA" ]
  curl -fsSLO "https://go.dev/dl/${GO_TGZ}"
  echo "${GO_SHA}  ${GO_TGZ}" | sha256sum -c -
  rm -rf /usr/local/go && tar -xzf "$GO_TGZ" -C /usr/local
  rm -f "$GO_TGZ"
fi

# --- PowerShell (era-ship.ps1 / prepush wrappers), sha256 verified --------------------
if ! command -v pwsh >/dev/null; then
  cd /tmp
  PS_TGZ="powershell-${PWSH_VERSION}-linux-x64.tar.gz"
  if [ -z "$PWSH_SHA256" ]; then
    PWSH_SHA256="$(curl -fsSL "https://api.github.com/repos/PowerShell/PowerShell/releases/tags/v${PWSH_VERSION}" | jq -r --arg n "$PS_TGZ" '.assets[] | select(.name==$n) | .digest' | sed 's/^sha256://')"
  fi
  [ -n "$PWSH_SHA256" ]
  curl -fsSLO "https://github.com/PowerShell/PowerShell/releases/download/v${PWSH_VERSION}/${PS_TGZ}"
  echo "${PWSH_SHA256}  ${PS_TGZ}" | sha256sum -c -
  mkdir -p /opt/microsoft/powershell/7 && tar -xzf "$PS_TGZ" -C /opt/microsoft/powershell/7
  chmod +x /opt/microsoft/powershell/7/pwsh
  ln -sf /opt/microsoft/powershell/7/pwsh /usr/local/bin/pwsh
  rm -f "$PS_TGZ"
fi

# --- Playwright: Chromium + OS deps, browsers outside $HOME so every user sees them ----
if [ ! -d "${PLAYWRIGHT_BROWSERS_PATH}" ] || [ -z "$(ls -A "${PLAYWRIGHT_BROWSERS_PATH}" 2>/dev/null)" ]; then
  mkdir -p "${PLAYWRIGHT_BROWSERS_PATH}"
  PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH}" npx --yes "playwright@${PLAYWRIGHT_VERSION}" install --with-deps chromium
  chmod -R a+rX "${PLAYWRIGHT_BROWSERS_PATH}"
  rm -rf /var/lib/apt/lists/* /root/.npm
fi

# --- user: Ubuntu images already have `ubuntu` (uid 1000); create it on bare bases ------
id -u ubuntu >/dev/null 2>&1 || useradd -m -s /bin/bash -u 1000 ubuntu
echo 'ubuntu ALL=(ALL) NOPASSWD:ALL' > /etc/sudoers.d/ubuntu && chmod 0440 /etc/sudoers.d/ubuntu
mkdir -p /home/ubuntu && chown ubuntu:ubuntu /home/ubuntu

# --- login-shell PATH (Dockerfile ENV covers non-login shells) --------------------------
cat > /etc/profile.d/era-cloud.sh <<'PROFILE'
export PATH="/usr/lib/postgresql/16/bin:/usr/local/go/bin:$HOME/go/bin:$PATH"
PROFILE

rm -f /usr/sbin/policy-rc.d
echo "provision-system: ok"
````

### `scripts/cloud/era-env.sh`

````bash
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
````

### `scripts/cloud/era-cloud-db.sh`

````bash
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
````

### `scripts/cloud/era-cloud-install.sh`

````bash
#!/usr/bin/env bash
# Build-time install for the ERA cloud agent environment (`install` in .cursor/environment.json).
# Idempotent: safe on top of a previous Build. Runs from the repo root as the `ubuntu` user.
# Does NOT build apps (next build) - agents run scoped builds on demand.
#   ERA_CLOUD_APPS="era-clinic era-hotel-pms"   limit the app installs (default: all, see below)
set -uo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$here/era-env.sh" build
cd "$ERA_REPO_ROOT" || exit 1
LOG="$ERA_CLOUD_HOME/log"; mkdir -p "$LOG"
fail=0
step() { local id="$1"; shift; local t0=$SECONDS
  if "$@" >"$LOG/install-$id.log" 2>&1; then printf '  ok   %-28s %4ss\n' "$id" $((SECONDS-t0))
  else printf '  FAIL %-28s %4ss  (see %s)\n' "$id" $((SECONDS-t0)) "$LOG/install-$id.log"; tail -n 15 "$LOG/install-$id.log"; fail=1; fi; }
inside() { local d="$1"; shift; ( cd "$ERA_REPO_ROOT/$d" && "$@" ); }

echo "== era-cloud-install: node $(node -v), go $(go version | awk '{print $3}'), pwsh $(pwsh --version 2>/dev/null)"

# 0. Windows-only leftovers must not break npm on Linux (belt and braces; prompt P6 removes it from git).
if grep -q '^cache=[A-Za-z]:\\' era-finance-core/.npmrc 2>/dev/null; then
  echo "  warn: era-finance-core/.npmrc has a Windows cache= path; overriding for this install"
  export npm_config_cache="$HOME/.npm"
fi

# 1. root deps (Playwright, TypeScript, lint scripts) and shared packages in dependency order.
step root-npm-ci            inside . npm ci
step shared-packages        bash scripts/ci-build-packages.sh
# data-hub links @erafinance/database via file:, install + generate it first (as CI does).
step finance-database-prep  bash scripts/ci-prepare-finance-database.sh

# 2. cores + satellites, 2 in parallel (RAM-friendly). Each: npm ci, then Prisma client where the app has one.
install_app() {
  # "a+b" = install a, then b (b links a's workspace via file:, so they must never run concurrently).
  local spec="$1" d
  for d in ${spec//+/ }; do
    ( cd "$ERA_REPO_ROOT/$d" && npm ci ) || return 1
    case "$d" in
      era-orchestrator) ( cd "$ERA_REPO_ROOT/$d" && npm run db:generate ) || return 1 ;;
      era-finance-core|era-data-hub|era-bank-core) : ;;                  # postinstall generates
      *) if [ -f "$ERA_REPO_ROOT/$d/prisma/schema.prisma" ]; then ( cd "$ERA_REPO_ROOT/$d" && npx prisma generate ) || return 1; fi ;;
    esac
  done
}
export -f install_app; export ERA_REPO_ROOT
APPS="${ERA_CLOUD_APPS:-era-orchestrator era-finance-core+era-data-hub era-bank-core era-hotel-pms era-fnb-pos era-clinic era-retail-pos era-logistics era-construction era-crm era-auto-service era-wholesale era-bank era-bank-dbo}"
echo "== installing: $APPS"
if printf '%s\n' $APPS | xargs -P 2 -I{} bash -c 'if install_app {} >"'"$LOG"'/install-{}.log" 2>&1; then echo "  ok   {}"; else echo "  FAIL {}  (see '"$LOG"'/install-{}.log)"; tail -n 15 "'"$LOG"'/install-{}.log"; exit 1; fi'; then :; else fail=1; fi

# 2b. Finance API tests need @erafinance/api-contracts built (CI step "Prepare API test dependencies").
step finance-api-test-prep  bash -c '. scripts/cloud/era-env.sh finance; bash scripts/ci-prepare-finance-api-tests.sh'

# 3. Lab connector: frontend deps, Go modules, go:embed stub (frontend/dist is gitignored), Playwright browser match.
step lab-frontend-npm-ci    inside apps/era-lab-connector/frontend npm ci
step lab-go-mod-download    inside apps/era-lab-connector bash -c 'go mod download && mkdir -p frontend/dist && { [ -f frontend/dist/index.html ] || printf "<!doctype html><title>ci</title>\n" > frontend/dist/index.html; }'
want_pw="$(node -e "console.log(require('$ERA_REPO_ROOT/node_modules/@playwright/test/package.json').version)" 2>/dev/null || true)"
if [ -n "$want_pw" ] && [ "$want_pw" != "${PLAYWRIGHT_VERSION:-}" ]; then
  echo "  warn: repo @playwright/test=$want_pw but image has ${PLAYWRIGHT_VERSION:-?}; fetching matching Chromium"
  step playwright-browser   bash -c 'sudo -E env "PATH=$PATH" npx playwright install --with-deps chromium && sudo chmod -R a+rX "$PLAYWRIGHT_BROWSERS_PATH"'
fi

# 4. Test DB: init, start, create roles/DBs, apply EXISTING finance migrations, stop (state is baked into the Build disk).
step db-init-and-migrate    bash -c "'$here/era-cloud-db.sh' migrate-finance && '$here/era-cloud-db.sh' stop"

if [ "$fail" -eq 0 ]; then git rev-parse HEAD > "$ERA_CLOUD_HOME/install.ok" 2>/dev/null || date > "$ERA_CLOUD_HOME/install.ok"; echo "== install: OK"; else echo "== install: FAILED"; fi
exit "$fail"
````

### `scripts/cloud/era-cloud-start.sh`

````bash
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
````

### `scripts/cloud/era-cloud-verify.sh`

````bash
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
chk go>=1.26          bash -c 'go version | awk "{print \$3}" | sed "s/go//" | awk -F. "{exit !(\$1>1 || (\$1==1 && \$2>=26))}"'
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
````

### `AGENTS.md`

````markdown
# AGENTS.md

Chat language and code language rules live in `.cursor/rules/00-era-core.mdc` (read it first).
This file only adds what is specific to **Cursor cloud agents**. Everything below applies only when
`echo $ERA_CLOUD_AGENT` prints `1` (set in the cloud image). On a developer PC ignore this file.

## Cursor Cloud specific instructions

### Environment
- Ubuntu 24.04, Node 22, Go 1.27, PowerShell 7, Postgres 16, Redis 7, GTK4 + WebKitGTK 6, Playwright Chromium.
  Everything is installed and `npm ci` is done for every app. Postgres and Redis start automatically for each run.
- Load the test environment in every shell that runs tests: `source scripts/cloud/era-env.sh <profile>`
  - `finance` = DATABASE_URL for `erafinance`, REDIS_URL, finance secrets names from `.env.ci.example`, `NODE_ENV=test`, `TZ=UTC`
  - `build` = DATABASE_URL for `build` (data-hub, bank-core, `prisma generate`); default profile
  - `clinic` = DATABASE_URL for `era_clinic_ci`, CONTROL_PLANE_URL (mocked UI e2e)
  - `none` = no database variables
  App secrets (`finance`: JWT/PII/audit keys; `clinic`: SSO/service tokens) are exported only by the profile that needs them. Run orchestrator and satellite jest under `build` or `none`: exporting those keys globally breaks specs that assert "key missing" (e.g. orchestrator `pii-crypto.util.spec.ts`).
  All values are generated inside this VM and are test-only. Never print them, never commit them, never ask for real ones.
- Services: `bash scripts/cloud/era-cloud-db.sh status|start|stop|migrate-finance|reset-finance`.
  `migrate-finance` applies the repo's existing migrations. Migrations are create-only; never `migrate reset`, `db push`, or edit an applied migration.
- Smoke check of the whole environment: `bash scripts/cloud/era-cloud-verify.sh` (add `--ship` or `--full` for more).

### Running things (mirrors `.github/workflows/ci.yml`; scope to the package you touched)
| Area | Commands (run in the package dir, add `--maxWorkers=2`) |
|---|---|
| Shared packages | `bash scripts/ci-build-packages.sh` after editing anything under `packages/*` |
| Orchestrator | `npm run db:generate`, `npm run test:api`, `npm run build` |
| Finance core | profile `finance`; `npm run db:migrate:deploy`, `npm run lint -w @erafinance/api`, `npm run test -w @erafinance/api -- --testPathPattern=src/ --testPathIgnorePatterns=e2e-spec --ci --forceExit --testTimeout=120000`, `npm run test:integration -w @erafinance/api -- --ci` |
| Data hub, bank-core | profile `build`; `npm run test -w @era/data-hub-api` / `npm test -- --ci` |
| Satellites (`era-hotel-pms`, `era-clinic`, ...) | `npx prisma generate`, `npm test`, `npm run lint` (if configured), `npm run build` (one at a time, `NODE_OPTIONS=--max-old-space-size=4096`) |
| Lab connector (Go) | `cd apps/era-lab-connector && go vet ./... && go test ./internal/... -p 2 -parallel 2`; frontend: `cd frontend && npm test && npx tsc --noEmit` |
| Mocked UI e2e | `VITE_MOCK=1 npm run qa:ui -- --project=lab-connector --workers=1`; clinic project needs `next start` on 3203 with profile `clinic` and `PLAYWRIGHT_SKIP_WEBSERVER=1` |
| Repo gates | `node scripts/era-ship-prepush.mjs --quality-only`, `npm run lint:cursor-rules`, `node --test scripts/__tests__/*.spec.mjs` |

Screenshot baselines are per platform (`snapshots/<app>/linux/`). Generate or refresh Linux baselines only here, never on the PC:
`UPDATE_BASELINE=1 npm run qa:ui -- --project=<name>`, then show the diff in the PR.

### Git and delivery (differs from the PC rules)
- Work on a branch `cursor/<satellite>-<topic>`, commit with Conventional Commits using the prefixes in `.cursor/skills/era-git-ship/manifests.yaml`, push the branch, and open a PR **into `dev`** (never `master`).
- Never push to `dev`/`master`, never force-push, never merge, never run `era-ship.ps1 -Publish*`, never touch GitHub settings, workflows' secrets, or deployments. A human reviews and merges.
- One satellite per agent: stay inside the paths on its card (`docs/agent-cards/<id>.md`). Shared code (`packages/*`, `era-orchestrator`) only when the task says so, and say so in the PR.
- PR description = the report required by `.cursor/rules/01-era-dod.mdc` with real command output; anything not run is `NOT RUN: <reason>`.

### Never (cloud)
- No secrets: do not read or create `.env*`, deploy keys, tokens, droplet/server addresses, prod database URLs, `ENV_FILE`.
- No SSH/scp/rsync, no `scripts/pull-dbs-from-droplet.mjs`, no `docker` (not installed in phase 1), no production data, no customer data in tests or fixtures.
- No client hard-coding (customer names, org ids, emails, phones) in `src/`.

### Known quirks
- `prisma generate` rewrites tracked `generated/client/runtime/*.d.ts` with CRLF on Linux. Prepush restores them; do not commit them.
- Windows-only items are out of scope here: `npm run backup:legal-entities`, `*.bat`, PC-side `.ps1` helpers, the Android apps under `apps/clinic-*`.
- Cold `next build` of one satellite takes 1-2 minutes and ~3-4 GB RAM; run builds one at a time.
````

### `.cursor/rules/02-era-cloud-agent.mdc`

````markdown
---
description: Cursor cloud agent overlay (applies only when ERA_CLOUD_AGENT=1)
alwaysApply: true
---

# Cloud agent overlay

Applies **only** when `echo $ERA_CLOUD_AGENT` prints `1`. On a developer PC ignore this file completely.

In the cloud VM these PC-only rules from `00-era-core` are relaxed:
- You **may** commit on a branch `cursor/<satellite>-<topic>`, push it and open a PR into `dev`. Never push to `dev`/`master`, never force-push, never merge.
- You **may** run Postgres, Redis, Prisma generate/migrate deploy against the local test DB, builds and the full scoped test suite of the package you touched. Setup: `AGENTS.md` section "Cursor Cloud specific instructions".
- Still `--maxWorkers=2`, Playwright `--workers=1`, builds one at a time.

Unchanged and absolute: no secrets or `.env*`, migrations create-only, no client hard-coding, i18n az/ru/en, Asia/Baku time, tenancy, satellites never import each other, `NOT RUN` is not PASS, never write "done" without the 01-era-dod report.

Scope: a pinned agent reads `docs/agent-cards/<its-satellite>.md` first and edits only the paths it lists.
````

### Патч `.cursor/hooks/before-shell.mjs` (unified diff, применить как есть)

````diff
--- a/.cursor/hooks/before-shell.mjs	2026-12-06 18:48:20.119425366 +0400
+++ b/.cursor/hooks/before-shell.mjs	2026-12-06 18:48:20.139323656 +0400
@@ -17,13 +17,50 @@
   }
 }
 
+const PROTECTED_REFS = new Set(["dev", "master", "main"]);
+
+/** True when a `git push` command names dev/master/main as a destination, or deletes/mirrors refs. */
+export function pushTouchesProtectedRef(command) {
+  const cmd = String(command || "");
+  if (/--(delete|mirror|force|force-with-lease)\b|\s-f\b|\s-d\b/.test(cmd)) return true;
+  const after = cmd.split(/\bgit\s+push\b/i)[1] ?? "";
+  for (const tok of after.split(/\s+/).filter((t) => t && !t.startsWith("-"))) {
+    const dst = tok.includes(":") ? tok.split(":").pop() : tok;
+    const name = String(dst).replace(/^\+/, "").replace(/^refs\/heads\//, "");
+    if (PROTECTED_REFS.has(name)) return true;
+  }
+  return false;
+}
+
 /** Pure matcher used by unit tests. */
-export function matchShellCommand(command) {
+export function matchShellCommand(command, opts = {}) {
   const cmd = String(command || "");
+  // Cloud agents (ERA_CLOUD_AGENT=1 baked into the image) run unattended: an "ask" has nobody to answer it.
+  const cloud = opts.cloud ?? process.env.ERA_CLOUD_AGENT === "1";
+  const maxWorkers = Number(opts.maxWorkers ?? process.env.ERA_CLOUD_MAX_WORKERS ?? 2) || 2;
   const lower = cmd.toLowerCase();
 
-  /** @type {{ re: RegExp, permission: "deny" | "ask", reason: string, test?: (c: string) => boolean }[]} */
+  /** @type {{ re: RegExp, permission: "deny" | "ask", reason: string, test?: (c: string) => boolean, cloud?: "allow" | "deny" }[]} */
   const rules = [
+    // --- cloud-only hard stops (a human reviews and merges; agents never deliver or touch servers) ---
+    {
+      re: /\bgit\s+push\b/i,
+      permission: "deny",
+      reason: "Cloud agents push only their own branch and open a PR into dev. Never push dev/master/main, never delete or mirror refs.",
+      test: (c) => cloud && pushTouchesProtectedRef(c),
+    },
+    {
+      re: /\b(ssh|scp|rsync|sftp)\b|pull-dbs-from-droplet|deploy-droplet/i,
+      permission: "deny",
+      reason: "Cloud agents have no server access: no ssh/scp/rsync, no droplet scripts, no production data.",
+      test: () => cloud,
+    },
+    {
+      re: /\bgh\s+(pr\s+merge|workflow\s+run|secret|variable|repo\s+(edit|delete)|api)\b|era-ship(\.ps1)?\b.*-Publish(Dev|Master|Images|Deploy)/i,
+      permission: "deny",
+      reason: "Cloud agents do not merge, dispatch workflows, edit GitHub settings or run -Publish*. A human does.",
+      test: () => cloud,
+    },
     {
       re: /\bgit\s+push\b.*(--force|--force-with-lease|\s-f\b)/i,
       permission: "deny",
@@ -54,18 +91,21 @@
     {
       re: /\bgit\s+commit\b/i,
       permission: "ask",
+      cloud: "allow",
       reason: "git commit requires explicit user request (or era-ship flow).",
       test: (c) => !/era-ship/i.test(c),
     },
     {
       re: /\bdocker\s+compose\b.*\b(up|build|run)\b/i,
       permission: "ask",
-      reason: "Docker compose up/build/run — confirm (16 GB PC; prefer scoped local tests).",
+      cloud: "deny",
+      reason: "Docker compose up/build/run — confirm (16 GB PC; prefer scoped local tests). Cloud phase 1 has no Docker.",
     },
     {
       re: /\bdocker\s+run\b/i,
       permission: "ask",
-      reason: "docker run — confirm before starting containers on this PC.",
+      cloud: "deny",
+      reason: "docker run — confirm before starting containers on this PC. Cloud phase 1 has no Docker.",
     },
     {
       re: /\bprisma\s+migrate\s+reset\b/i,
@@ -109,7 +149,7 @@
       reason: "Test runners must keep maxWorkers <= 2 (or omit the flag; jest.base.cjs sets 2).",
       test: (c) => {
         const m = /--maxWorkers(?:=|\s+)(\d+)/i.exec(c);
-        if (m && Number(m[1]) > 2) return true;
+        if (m && Number(m[1]) > (cloud ? maxWorkers : 2)) return true;
         if (/--runInBand\s*=\s*false/i.test(c)) return true;
         return false;
       },
@@ -119,6 +159,12 @@
   for (const rule of rules) {
     if (!(rule.re.test(cmd) || rule.re.test(lower))) continue;
     if (rule.test && !rule.test(cmd)) continue;
+    if (cloud) {
+      if (rule.cloud === "allow") continue;
+      const permission = rule.cloud ?? (rule.permission === "ask" ? "deny" : rule.permission);
+      const reason = permission !== rule.permission ? `${rule.reason} (cloud: nobody can confirm; stop and report it in the PR)` : rule.reason;
+      return { permission, reason };
+    }
     return { permission: rule.permission, reason: rule.reason };
   }
   return { permission: "allow", reason: "" };
````

### Тесты: дописать в конец `scripts/__tests__/hooks-matchers.spec.mjs` (и добавить `pushTouchesProtectedRef` в импорт из `before-shell.mjs`)

````js
// Append to scripts/__tests__/hooks-matchers.spec.mjs (extend the existing import with pushTouchesProtectedRef).
test("default (PC) behaviour is unchanged when cloud is off", () => {
  assert.equal(matchShellCommand("git commit -m x", { cloud: false }).permission, "ask");
  assert.equal(matchShellCommand("docker run nginx", { cloud: false }).permission, "ask");
  assert.equal(matchShellCommand("ssh root@host", { cloud: false }).permission, "allow");
});

test("cloud: commit allowed, ask becomes deny, docker denied", () => {
  const c = { cloud: true };
  assert.equal(matchShellCommand("git commit -m 'feat(clinic): x'", c).permission, "allow");
  assert.equal(matchShellCommand("git stash", c).permission, "deny");
  assert.equal(matchShellCommand("docker compose up -d", c).permission, "deny");
  assert.equal(matchShellCommand("curl https://raw.githubusercontent.com/x/y", c).permission, "deny");
});

test("cloud: push only own branch; never dev/master/main, force, delete", () => {
  const c = { cloud: true };
  assert.equal(matchShellCommand("git push -u origin cursor/clinic-lab-orders", c).permission, "allow");
  assert.equal(matchShellCommand("git push origin cursor/dev-tooling", c).permission, "allow");
  assert.equal(matchShellCommand("git push origin dev", c).permission, "deny");
  assert.equal(matchShellCommand("git push origin HEAD:master", c).permission, "deny");
  assert.equal(matchShellCommand("git push origin HEAD:refs/heads/dev", c).permission, "deny");
  assert.equal(matchShellCommand("git push --force origin cursor/x", c).permission, "deny");
  assert.equal(matchShellCommand("git push origin --delete cursor/x", c).permission, "deny");
  assert.equal(pushTouchesProtectedRef("git push -u origin feature/x"), false);
});

test("cloud: no servers, no publish, no merge", () => {
  const c = { cloud: true };
  assert.equal(matchShellCommand("ssh deploy@host", c).permission, "deny");
  assert.equal(matchShellCommand("node scripts/pull-dbs-from-droplet.mjs", c).permission, "deny");
  assert.equal(matchShellCommand("gh pr merge 12", c).permission, "deny");
  assert.equal(matchShellCommand("pwsh era-ship.ps1 -PublishDev", c).permission, "deny");
});

test("cloud: worker cap follows ERA_CLOUD_MAX_WORKERS (default 2)", () => {
  assert.equal(matchShellCommand("npx jest --maxWorkers=4", { cloud: true }).permission, "deny");
  assert.equal(matchShellCommand("npx jest --maxWorkers=4", { cloud: true, maxWorkers: 4 }).permission, "allow");
  assert.equal(matchShellCommand("npx jest --maxWorkers=2", { cloud: true }).permission, "allow");
});

test("cloud: destructive rules stay denied", () => {
  const c = { cloud: true };
  assert.equal(matchShellCommand("git reset --hard", c).permission, "deny");
  assert.equal(matchShellCommand("npx prisma migrate reset", c).permission, "deny");
  assert.equal(matchShellCommand("npx prisma db push", c).permission, "deny");
});
````


## 4. Приёмка (на ПК; облачное — NOT RUN)

1. `node --check .cursor/hooks/before-shell.mjs` и `node --test scripts/__tests__/hooks-matchers.spec.mjs` — PASS (в т.ч. новые облачные тесты и неизменность поведения без `ERA_CLOUD_AGENT`).
2. `npm run lint:cursor-rules` — PASS.
3. `node -e "JSON.parse(require('fs').readFileSync('.cursor/environment.json','utf8').replace(/^\s*\/\/.*$/gm,''))"` — без ошибки.
4. `git ls-files --stage scripts/cloud .cursor/cloud` — режим `100755` у всех `.sh`.
5. `grep -rniE "password|passwd|secret" AGENTS.md .cursor/environment.json .cursor/Dockerfile scripts/cloud` показывает только **имена переменных**, ни одного значения.
6. `node --test scripts/__tests__/*.spec.mjs` целиком, затем `git status --short`: только ваши файлы.
7. NOT RUN (cloud-only, выполнит Мика в первой сборке): `bash scripts/cloud/era-cloud-verify.sh`, затем `--ship` и `--full`.

## 5. Отчёт (по-русски, коротко)
1. Таблица П1–П5: сделано / частично / NOT RUN, ключевые файлы.
2. Что нашёл уже сделанным другими промптами и где пересеклись.
3. Приёмка: команда → результат с реальным выводом.
4. Находки для скраба/Чингиза (из П5).
5. Список для DevOps (П6).
6. Явно: ничего не закоммичено.
