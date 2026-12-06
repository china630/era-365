# ERA: исправления по полному прогону тестов на сервере Мики (2026-12-06)

> Для Cursor. Исполни целиком, **без коммитов**. Чат по-русски; код, комментарии и repo-доки по-английски.
> Основание: полный прогон CI-зеркала на Linux-боксе (Debian 13, Node 22.23.5, Go 1.27, Postgres 17 + Redis локально, Playwright Chromium) на `dev` = `fb054d104bd9` (контент = `master` `484e1fa810d1`), 06.12.2026 17:34–17:48 Asia/Baku.
> Логи у Мики: `/workspace/era-ship-notes/logs/*.log` (на ПК их нет, всё нужное процитировано ниже).

## 0. Порядок и соседние промпты

Этот промпт — **третий** в очереди и выполняется отдельно, после:
1. `docs/era-secrets-scrub-cursor-prompt.md`
2. `docs/era-lab-connector-v0.4.6-send-and-ui-cursor-prompt.md`

`docs/era-auth-password-change-cursor-prompt.md` — **на паузе**, не исполнять и не тянуть из него ничего.

Не дублируй то, что принадлежит соседним промптам. Если пункт ниже уже сделан ими — проверь и отметь «сделано в <промпт>»:

| Тема | Владелец | Что делаешь здесь |
|---|---|---|
| Приватный ключ `era-clinic/src/domain/lis/lis-update-dev-private.pem.example`, `verify_test.go`, вшитый публичный ключ | v0.4.6 §2 (+ secrets WP4: `.gitignore`, gitleaks) | ничего; только убедись, что файла нет и `go test ./internal/core/update/...` без Skip |
| Литералы секретов в `ci.yml`, `qa-pr.yml:68-87`, `design-regression.yml` | secrets WP7 / §2.5 | ничего. Правка `qa-pr.yml` ниже (П3) — **другие строки** того же файла: не откатывай их изменения |
| Новые шаги prepush (секрет-сканы), job `secrets-scan`, `check-client-bundle-secrets` после `next build` | secrets §6.3–6.4 | ничего; П1/П2 ниже трогают **другие** места `era-ship-prepush.mjs`/SKILL.md — сохрани их правки |
| Auth throttle в orchestrator (`AuthRateLimitGuard`, `trust proxy`) | secrets WP6 | ничего |
| Throttle `GET /v1/connector/resolve` (не работает, см. П5) | **этот промпт** | П5, опирается на `trust proxy` из WP6 |
| Тенант-обёртки `lis_v1.controller.ts`, снапшоты lab-connector, которые меняет 0.4.6 | v0.4.6 §1, §7 | П3 меняет только **шаблон пути** снапшотов и .gitignore; сами PNG 0.4.6 не трогай |

## 1. Правила

- Без `commit/push/branch/stash/reset/checkout -- <path>`. Чужие незакоммиченные изменения не трогать.
- `.env*` не открывать и не печатать. Только плейсхолдеры в духе `.env.ci.example`.
- Миграции не нужны. Если вдруг понадобится — только create-only.
- ПК: максимум 2 воркера (`--maxWorkers=2`, `go test -p 2`, Playwright `--workers=1`). Не поднимай сервисы, Docker, БД. Что не запускается на ПК — `NOT RUN` с причиной (Мика перепрогонит на сервере).
- Без хардкода клиента.

## 2. Итог прогона (для контекста)

Всё, что гейтит CI, зелёное, кроме пунктов ниже: orchestrator (559 jest + build), data-hub (14 + build), finance (migrate, eslint, unit 196, integration 306, build), bank-core (233), hotel 855, fnb 148, clinic 1102, retail 166, crm 247 (+ build у всех), node `scripts/__tests__` 84, quality-gates, cursor-rules lint, lab-connector Go 32 пакета, vitest 24, mocked UI lab 14 и clinic 30 (после baseline).

## 3. Исправления

### П1. `ship:prepush` на Linux всегда FAIL из-за CRLF в индексе (блокер для шипа с сервера)
- Симптом: `node scripts/era-ship-prepush.mjs --quality-only` → все gates PASS, затем `FAIL: working tree dirty inside this ship's scope (2 files)`: `era-hotel-pms/prisma/scripts/migrate-contract-pricing-to-derived.ts`, `era-orchestrator/apps/web/components/layout/orch-header.tsx`. Свежий clone на Linux сразу показывает их как modified.
- Причина: `.gitattributes:2-5` требует `eol=lf`, а блобы в индексе с CRLF: `orch-header.tsx` = `i/crlf` (коммит `12ea26856` «store the header with LF» не сработал), `migrate-contract-pricing-to-derived.ts` = `i/-text` (git считает его не-текстом, внутри CRLF). На Windows это скрыто, на Linux checkout всегда «грязный», а `restoreEolOnlyDirt` (`scripts/era-ship-prepush.mjs`, функция `restoreEolOnlyDirt`) их не лечит.
- Сделать: перевести оба файла в LF без изменения содержимого (сохранить как UTF-8 без BOM, LF; если в hotel-файле есть NUL/BOM — убрать). Затем `git add --renormalize -- <оба файла>` (это staging, не коммит; коммитит пользователь). Проверить `git ls-files --eol -- <файлы>` → `i/lf`. Затем `git ls-files --eol | Select-String 'i/crlf|i/mixed'` по всему репо — должно быть пусто (иначе перечисли в отчёте и нормализуй так же).
- Приёмка: `git diff --ignore-cr-at-eol --stat` пусто по этим файлам; в отчёте вывод `git ls-files --eol` для обоих.

### П2. Тесты и qa:ui пачкают отслеживаемые файлы (дерево грязное после gate'ов)
После полного прогона `git status` показывает изменённые **tracked** файлы:
1. `scripts/baselines/design-token-baseline.json` — его перезаписывает тест `scripts/__tests__/design-tokens.spec.mjs:24-35` (`runLint(["--update-baseline"])`), путь жёстко в `scripts/lint-design-tokens.mjs:16`. Сделать: `lint-design-tokens.mjs` берёт путь из env `DESIGN_TOKEN_BASELINE_PATH` (дефолт — текущий), тест пишет во временный файл (`fs.mkdtempSync(os.tmpdir())`) и копирует туда текущий baseline перед проверкой «no regression». Проверь так же `token-layers.spec.mjs` и `baku-clock.spec.mjs` (`scripts/lint-baku-clock.mjs:19,304-307`) — если тесты пишут в `scripts/baselines/`, тот же приём.
2. `e2e/mocked/artifacts/**` (4 PNG) и `e2e/mocked/playwright-report/index.html` — **закоммичены**, а `e2e/mocked/guards.ts:236-240` и reporter перезаписывают их на каждом прогоне. Сделать: `git rm --cached -r e2e/mocked/artifacts e2e/mocked/playwright-report` (только индекс, файлы оставить), добавить их и `test-results/` в `.gitignore`.
3. `era-finance-core/package-lock.json` — устарел: после `npm install` в `era-finance-core/packages/database` (из `scripts/ci-prepare-finance-database.sh`) npm дописывает метаданные linked `packages/satellite-kit` (`libphonenumber-js`, `@nestjs/common|core|platform-express` в dev/peer). Сделать: `npm install --package-lock-only --ignore-scripts` в `era-finance-core` (только lock, без установки), убедиться, что дифф — только эти метаданные satellite-kit.
4. Prisma `generated/client/runtime/{client,index-browser}.d.ts` (orchestrator database/mdm-database, data-hub, bank-core) после `prisma generate` на Linux получают CRLF. Это EOL-only, prepush их восстанавливает — **не править**, только упомянуть в отчёте, что поведение ожидаемое.
- Приёмка: после `node --test scripts/__tests__/*.spec.mjs` и `npm run qa:ui -- --project=lab-connector` команда `git status --short` не показывает tracked-изменений (кроме ваших правок).

### П3. Mocked UI: нет закоммиченных baseline-снапшотов; Go-джоб qa-pr не соберётся на Ubuntu
- Симптом: с `CI=true` первый прогон `qa:ui` падает: lab-connector 4 теста (`event-log.spec.ts:29`, `i18n.rawkeys.spec.ts:15` ×3), clinic 10 тестов (`lab-orders.spec.ts:20`, `lis.spec.ts:20`, `reception.spec.ts:20`) с `A snapshot doesn't exist at e2e/mocked/snapshots/...`. Второй прогон зелёный (14/14 и 30/30) — логика тестов исправна.
- Причина: `e2e/mocked/snapshots/` не в git; `e2e/mocked/guards.ts:241` сравнивает скриншоты только при `CI`/`UPDATE_BASELINE`, поэтому на ПК без `CI` всё зелёное, а в CI и на сервере — красное. Шаблон `e2e/mocked/playwright.config.ts:45` и `:64` без платформы — Windows- и Linux-рендер шрифтов несовместимы.
- Сделать:
  - `snapshotPathTemplate: '{testDir}/../snapshots/lab-connector/{platform}/{arg}{ext}'` (и `clinic/{platform}/…`).
  - В `guards.ts` при отсутствии baseline для текущей платформы без `UPDATE_BASELINE=1` — понятная ошибка с подсказкой команды, не тихий skip.
  - Сгенерировать **win32**-baseline на ПК (`$env:UPDATE_BASELINE='1'; npm run qa:ui -- --project=lab-connector --project=lab-connector-1024`), для clinic — только если clinic поднимается на ПК без сервисов; иначе `NOT RUN`. **Linux**-baseline сгенерирует Мика на сервере в следующем раунде (в отчёте отметь это).
  - Если v0.4.6 уже добавил/обновил PNG — перенеси их в `win32/` без перегенерации.
  - `.github/workflows/qa-pr.yml`, job `go-connector` (сейчас `go vet ./...` и `go test ./internal/...` на чистом ubuntu упадут: `internal/app` тянет Wails v3, нужен `pkg-config` + `gtk4` + `webkitgtk-6.0`; на сервере подтверждено — без пакетов `[build failed]`, с ними 32/32 ok): перед `gofmt` добавить шаг `sudo apt-get update && sudo apt-get install -y pkg-config libgtk-4-dev libwebkitgtk-6.0-dev`. Не трогай строки с литералами (их правит secrets-промпт).
- Приёмка: `npm run qa:ui -- --project=lab-connector --project=lab-connector-1024` на ПК зелёный c `$env:CI='1'`; структура `snapshots/<app>/win32/`; в `qa-pr.yml` новый шаг.

### П4. Документация ship устарела (вводит агентов в заблуждение)
- `.cursor/skills/era-git-ship/SKILL.md` (раздел «CI/CD pause»): «lists are **empty** (2026-12-01)», а `scripts/ci-cd-pause.mjs` сейчас паузит 6 каталогов (`era-logistics`, `era-construction`, `era-auto-service`, `era-wholesale`, `era-bank`, `era-bank-dbo`). Привести текст к коду (список берётся из файла, без дат-утверждений).
- `docs/cursor-rules-migration.md:16` и `docs/era-cursor-rules-audit-and-qa-plan.md:170,189` обещают `.cursor/rules/80-git-ship.mdc`, а в репо по-прежнему `.cursor/rules/era-git-ship.mdc`. Выбери одно: либо переименуй файл в `80-git-ship.mdc` (и прогони `npm run lint:cursor-rules`), либо поправь эти строки доков. Предпочтительно переименовать — так задумано миграцией.
- Добавь короткий раздел «Linux ship host» в SKILL.md: Node 22, `bash scripts/ci-build-packages.sh` (скрипт без бита +x — CI делает `chmod +x`), для `apps/era-lab-connector` нужны `pkg-config libgtk-4-dev libwebkitgtk-6.0-dev`, `era-ship.ps1` работает в PowerShell 7 на Linux (проверено: парсится, `-ListScopes` и `-PublishDev -DryRun` ок).
- Secrets-промпт тоже правит SKILL.md (перечень gate'ов prepush) — не перетирай его текст.
- По желанию: `git update-index --chmod=+x scripts/ci-build-packages.sh scripts/ci-prepare-finance-database.sh scripts/ci-prepare-finance-api-tests.sh` (staging, без коммита).

### П5. Throttle на `GET /v1/connector/resolve` не работает (реальный баг безопасности)
- Факт: `era-orchestrator/apps/api/src/satellite-events/connector-resolve.controller.ts:51-57` вешает `@Throttle({ default: { limit: 30, ttl: 60_000, generateKey } })`, но `ThrottlerGuard` нигде не применяется: в `app.module.ts:87-92` (`:89`) `APP_GUARD` = только `JwtAuthGuard`, импорт `ThrottlerGuard` (`:6`) не используется, `@UseGuards(ThrottlerGuard)` в коде нет. Значит перебор `orgCode` ничем не ограничен.
- Сделать (без глобального guard — так же решил secrets WP6): `@UseGuards(ThrottlerGuard)` на `ConnectorResolveController`. IP брать как `req.ip` — после WP6 (`trust proxy`) он корректный; ветку с сырым `x-forwarded-for` в `connectorResolveThrottleKey` (`:36-40`) оставить только как fallback, если `req.ip` пуст.
- Тест (jest, `--maxWorkers=2`): 31-й запрос за минуту с одного IP+orgCode → 429; другой orgCode с того же IP проходит; разные IP — независимые счётчики.
- Если secrets WP6 ещё не сделал `trust proxy` — отметь зависимость в отчёте, guard всё равно добавь.

### П6. Windows-путь в `era-finance-core/.npmrc`
- `era-finance-core/.npmrc:2` `cache=D:\DockerData\erafinance_erp\npm-cache`. На Linux/CI npm создаёт каталог с буквальным именем `D:\DockerData\…` внутри `era-finance-core/packages/database/` (виден как untracked на сервере).
- Сделать: убрать `cache=` из закоммиченного `.npmrc` (с комментарием по-английски: machine-specific cache belongs in the user-level npmrc). Пользователю в отчёте одна строка: `npm config set cache "D:\DockerData\erafinance_erp\npm-cache"` (глобально на ПК), чтобы кэш остался на D:.

### П7. Приостановленные сателлиты (не гейтят CI, но красные — долг перед снятием паузы)
CI их стабит (`scripts/ci-cd-pause.mjs`), поэтому деплой не блокируют. Чинить **минимально** (без новых фич), чтобы снятие паузы не дало красный CI:
1. `next build` падает во всех 5 nest-сателлитах: `./nest/bridge.ts:1:31 Could not find a declaration file for module 'express'` — `era-logistics`, `era-wholesale`, `era-auto-service`, `era-bank`, `era-bank-dbo`. Причина: в их `tsconfig.json` (`exclude` на строке 20; у bank-dbo — 23) нет `"nest"`, а у рабочих сателлитов (clinic, hotel, crm) есть. Сделать: добавить `"nest"` (и `"__tests__"`, `"prisma"`, где отсутствует) в `exclude`, как в `era-clinic/tsconfig.json`.
2. `era-construction`: `app/projects/[id]/page.tsx:72:24` — `allReqs.filter((r: { project?: { id: string } }) => …)` не совместим с типом `Requisition`. Сделать: типизировать `allReqs` как `Requisition[]` и фильтровать `r.project?.id === id` (добавить `project?: { id: string }` в тип `Requisition`, если поля нет).
3. Jest: тесты всё ещё импортируют удалённые Next-роуты `app/api/**` (переехали в `nest/`): logistics 15 fail (`__tests__/log-{pod,trip,ref,plat}-negative.spec.ts`, `logistics-rbac-{doors,inventory}.spec.ts`), wholesale 18 fail (`ws-{ord,pick,credit,plat}-negative.spec.ts`, `wholesale-rbac-doors.spec.ts`), auto-service (`auto-rbac-{inventory,doors}.spec.ts`, `saas-wave10-cron-discover.spec.ts`, `saas-wave4-cron.spec.ts`), bank (`bank-rbac-role-name-grep.spec.ts:35-36` сканирует `app/api`). Сделать: перевести импорты на nest-контроллеры/сервисы (как это сделано в clinic/hotel `__tests__`), сканеры — на `nest/` (`ENOENT … app/api`). Если тест проверяет то, чего больше нет, — удалить с пояснением в отчёте, не `skip`.
- Приёмка: в каждом из 6 каталогов `npm test -- --maxWorkers=2` и `npm run build` — если по памяти на ПК не влезает, `NOT RUN`, Мика перепрогонит.

## 4. Не делать
- Не добавлять глобальный `APP_GUARD` ThrottlerGuard.
- Не трогать файлы ключей, литералы секретов, gitleaks, prepush-секрет-сканы (соседние промпты).
- Не менять логику тестов ради зелёного; не `skip`.
- Не снимать паузу в `scripts/ci-cd-pause.mjs`.

## 5. Gates (в конце, по очереди, 2 воркера)
1. `node scripts/era-ship-prepush.mjs --quality-only` — PASS **и** без FAIL про dirty tree (П1).
2. `node --test scripts/__tests__/*.spec.mjs` и затем `git status --short` без tracked-мусора (П2).
3. `npm run lint:cursor-rules`.
4. `era-orchestrator`: `npx jest` по новому spec П5 `--maxWorkers=2`; `npm run test:api` если влезает.
5. `npm run qa:ui -- --project=lab-connector --project=lab-connector-1024` с `$env:CI='1'` (П3).
6. Paused-сателлиты (П7): `npm test -- --maxWorkers=2` в каждом; `npm run build` по одному, `NODE_OPTIONS=--max-old-space-size=4096`, или `NOT RUN`.
7. `git ls-files --eol | Select-String 'i/crlf|i/mixed'` — пусто.

## 6. Отчёт (по-русски, коротко)
1. Таблица П1–П7: сделано / частично / NOT RUN / «сделано в <соседнем промпте>», ключевые файлы.
2. Пересечения с secrets-scrub и v0.4.6: что нашёл уже сделанным, где были конфликты в одном файле и как свёл.
3. Gates: команда → результат (последние строки ошибок целиком, без секретов).
4. Что должен сделать пользователь (глобальный npm cache, коммит) и что Мика (Linux-baseline, перепрогон).
5. Явно: ничего не закоммичено.
