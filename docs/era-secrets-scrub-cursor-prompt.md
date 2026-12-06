# ERA: вычистить открытые секреты из кода и поставить заслоны, чтобы они не вернулись

> Для Cursor. Исполни целиком, без коммитов. Чат с пользователем по-русски, код, комментарии и repo-доки по-английски.
> Составлено 2026-12-06 (Asia/Baku) по прочтению кода на ПК (read-only). Все `file:line` проверены на этот день, но перед правкой перечитай место.

---

## 0. Решение владельца и жёсткие правила

**Решение (t230u):** пароли и PIN **не меняем**, секреты **не ротируем**. Мы убираем открытый текст из кода, доков, CI, примеров и клиентских бандлов (хэши в БД не трогаем) и вводим правила и проверки, чтобы он не вернулся.

Что это значит на практике:

- Существующие учётки продолжают входить **с теми же** паролями и PIN. Никаких принудительных смен, `mustChangePassword`, `sessionVersion`, сброса паролей, перехеширования паролей пользователей.
- Прод-секреты не меняем и в этом промпте не трогаем. Прод-`.env` не открываем.
- Это **не стирает git history и уже опубликованные публичные образы GHCR**. Это решается позже (репозиторий и GHCR станут приватными), здесь вне scope. Просто не обещай обратного в доках и отчёте.

Правила окружения (нарушать нельзя):

1. ПК только для чтения репозитория. Запись разрешена только в рабочее дерево репо там, где этого требует задача (код, доки, workflows, скрипты) и во временные файлы под `tmp/` (он в `.gitignore`).
2. **Никогда не открывай и не печатай `.env*` с реальными значениями, прод-секреты, содержимое `tmp/secrets-scrub/*`.** `*.example` читать можно, но значения секретов в чат, логи, отчёт и новые файлы не копируй.
3. **Не печатай сами значения** дефолтного пароля управления и дефолтного PIN сотрудника (в этом документе: "the default management password" и "the default staff PIN"). Везде, включая отчёт, только `file:line` и id отпечатка. Не цитируй строки с ними в выводе: маскируй при показе.
4. `rg` на ПК нет, ищи через `git grep`. Только отслеживаемые файлы плюс явные пути.
5. Нет `npm install`, поднятия сервисов и Docker. Машина слабая: 16 GB RAM, **максимум 2 воркера** (`--maxWorkers=2`, Node-тесты `--test-concurrency=2`). Единственное исключение по ресурсам: один `next build` для `era-orchestrator/apps/web` (раздел 8). Если на ПК не хватает памяти или зависимостей, не вози: пометь шаг `NOT RUN` с причиной (CI покроет, раздел 6).
6. Миграции Prisma только **create-only**: новая папка миграции, существующие не править. Не запускай `prisma migrate`, backfill и сидеры. Пользователь запустит сам.
7. Не коммить, не пушь, не создавай ветки. Пользователь коммитит и деплоит сам.
8. Без клиентских названий в коде, именах файлов, тестах и доках (в именах файлов вида `load-*-staff.cjs` звёздочка вместо названия клиента: не копируй его в новые файлы).
9. Все новые пользовательские строки UI: AZ/RU/EN в существующих i18n-каталогах.
10. Если место, описанное ниже, изменилось, найди текущее самостоятельно, не угадывай, и отметь расхождение в отчёте.

**Связь с другими промптами.** Существует `docs/era-auth-password-change-cursor-prompt.md` (смена пароля, forced change, reset, session invalidation). Здесь он **не исполняется**. Всё, что в нём про `mustChangePassword`, `sessionVersion` и принудительную смену, сюда не тащи. Пересечения (throttle, bootstrap, prod-init) делает **этот** промпт; если позже будет исполняться тот, он должен учесть уже сделанное здесь.
Локальная ветка DevOps `chore/secrets-placeholders-gitleaks` (e1755207b, не запушена) **заменяется** результатом этого промпта. Не cherry-pick'ай её, не опирайся на неё.

---

## 1. Принцип: как искать значения, никогда их не печатая

Нужны два вида детекции:

- **Известные значения** (дефолтный пароль управления, дефолтные PIN, демо-креды лаборатории, значения секретов из `*.example`, ключ коннектора). Их нельзя записать в `.gitleaks.toml` открыто. Решение: **отпечатки** (salted sha256) в репо плюс локальный файл со значениями вне git.
- **Неизвестные хардкоды** (любой другой литерал в роли пароля, PIN, токена, ключа). Решение: паттерны по **классу** (имя ключа плюс литерал) в `.gitleaks.toml` и в собственном сканере. Паттерн не содержит значений.

### 1.1 Step 0 (делать ПЕРВЫМ, до любой правки)

Создай `scripts/secrets-scrub/capture-known-values.mjs` (Node ESM, без зависимостей). Он:

1. Читает значения из перечисленных ниже источников (только чтение, `fs.readFileSync` по tracked-файлам) и пишет их в **`tmp/secrets-scrub/known-values.json`** (проверь `git check-ignore -v tmp/secrets-scrub/known-values.json`; если не игнорируется, добавь `tmp/secrets-scrub/` в `.gitignore`; файл на диске права только владельцу).
2. Для каждого значения считает `sha256(salt || ":" || value)` и пишет в **коммитимый** `scripts/secrets-scrub/known-fingerprints.json`: `{ "version":1, "salt":"<random 16 bytes hex, фиксирован в файле>", "entries":[{ "id":"mgmt-default", "kind":"password|pin|token|key", "len":N, "sha256":"..." }] }`. Значений в нём нет, только id, длина и хэш. Низкоэнтропийные значения (PIN) подбираемы по хэшу: это осознанно допустимо, значения и так уже опубликованы.
3. Печатает в stdout только `id`, `kind`, `len`, количество источников. Никогда значения.
4. Идемпотентен. Если источник уже вычищен, берёт значение из `git show HEAD:<path>` (HEAD пока содержит старые значения, у пользователя нет коммитов); если `tmp/.../known-values.json` уже есть, дополняет, а не затирает.

Источники значений (чтение регэкспом по месту, значение не логировать):

| id | где брать |
|---|---|
| `mgmt-default` | the default management password: `packages/satellite-kit/src/platform-super-admin.ts:3` (экспорт дефолта) |
| `staff-pin-default-4` | the default staff PIN: fallback в `era-clinic/src/lib/staff-provision.ts:210` (`p.pin ?? <literal>`) |
| `staff-pin-default-6` | 6-значный fallback в `era-fnb-pos/src/lib/staff-provision.ts:79` |
| `lab-demo-owner-password`, `lab-demo-cashier-pin`, `lab-demo-waiter-pin` | `packages/era-contracts/src/lab-demo.ts:10-13` |
| `kiosk-pin` | `apps/clinic-nurse-app/android/.../MainActivity.kt:145` (константа) и `App.tsx:83` (fallback) |
| `bank-demo-password` | `era-bank/prisma/seed-demo.ts:19` |
| `bank-dbo-demo-api-key` | `era-bank-dbo/prisma/seed-demo.ts:13` |
| `env-example:<file>:<KEY>` | для каждого tracked `*.example` / `*.env.example` / `env.production.example` / `docker/*.env*`: все ключи по маске `/(SECRET|PASSWORD|PASSPHRASE|TOKEN|API_KEY|PRIVATE_KEY|PIN|SALT|ENCRYPTION_KEY|HASH_KEY)/i`, значение которых **не** плейсхолдер (плейсхолдер: пусто, `CHANGE_ME*`, `<...>`, `${...}`, `your-*`, `replace*`, `example*`, `xxx*`) |
| `ci-literal:<file>:<line>` | литералы секретных ключей в `.github/workflows/*.yml` (раздел 2.5) |
| `connector-key` | тело PEM из `era-clinic/src/domain/lis/lis-update-dev-private.pem.example` (отпечаток от нормализованного base64 без заголовков) |
| `compose-default:<KEY>:<n>` | значения `${KEY:-default}` для секретных ключей в `docker-compose*.yml` (раздел 2.6) |

Запусти один раз, убедись, что stdout не содержит значений, и сохрани список id для отчёта. **Если какой-то id не найден, это уже находка: отметь, не придумывай значение.**

### 1.2 Сканер `scripts/check-no-known-secrets.mjs`

Node ESM без зависимостей. Режимы:

- **Local exact** (если есть `tmp/secrets-scrub/known-values.json`): подстрока по значениям. Для значений длиной ≥ 8 искать подстроку без контекста. Для коротких (PIN) искать **целый токен в кавычках/значение присваивания в контексте имени** (`pin|pass|pwd|code|secret|token` в ±60 символах слева на той же строке, граница слева и справа не `[A-Za-z0-9]`), иначе шум (числа в датах, суммах, ID).
- **Fingerprint** (всегда, в CI): извлекает из каждого tracked текстового файла кандидатов: строковые литералы, значения после `=`/`:` до конца строки/кавычки, токены `[A-Za-z0-9_\-+/=.]{4,128}`; считает `sha256(salt:cand)`, сверяет с `known-fingerprints.json` с теми же правилами контекста для коротких значений (`len < 8`).
- **Generic** (`--generic`): паттерн по классу: литерал в кавычках (≥ 4 символа) в присваивании ключу с именем `pass(word|wd)?|pwd|pin|secret|token|api[_-]?key|private[_-]?key|passphrase`, исключая чтение из окружения (`process.env`, `${`, `os.Getenv`, `secrets.`), плейсхолдеры, i18n-ключи, значения вида `<...>`, типы и имена полей. Вывод: `file:line key=<name> len=<n>`, без значения.
- Пропускает бинарники, `node_modules`, `package-lock.json`, `dist`, `.next`, `build`, сам `known-fingerprints.json`, `scripts/__tests__/**`. Инлайн-исключение `secrets-scan:allow <причина>` разрешено **только** для `--generic` (нужная причина: тестовый вектор хэша и т.п.). **Для hit по отпечатку исключений нет.**
- Вывод: `path:line  id=<fingerprint-id>  kind=<kind>` и итог; exit 1 при любой находке. Значение никогда не печатается и не попадает в `Error.message`.
- Юнит-тесты `scripts/__tests__/check-no-known-secrets.test.mjs` (`node --test`): значения для теста **генерируются в тесте** (`crypto.randomBytes`), пишутся во временную папку, проверяется: находка, ненаходка на подстроке-шуме, контекстное правило для короткого PIN, отсутствие значения в stdout/stderr, `secrets-scan:allow` не спасает fingerprint-hit.

В `package.json` (root) добавь скрипты `secrets:capture`, `secrets:scan` (fingerprint + generic), `secrets:scan:local` (exact), `test:secrets-scan`.

---

## 2. Что нашли (проверь, дополни; места даны как `file:line`)

Значения везде опущены намеренно.

### 2.1 The default management password (суперадмин и демо)

Дефолт в коде и вокруг (целые токены в контексте пароля; подстрочные совпадения в хэш-заглушках шумом не считай):

- `packages/satellite-kit/src/platform-super-admin.ts:3` (определение дефолта), `:26-39` (функция `platformSuperAdminBootstrapPassword`, фоллбэк на дефолт).
- `era-orchestrator/prisma/scripts/upsert-platform-super-admins.ts:4,6,26-35,45-66` и копия `era-orchestrator/runtime-cjs/**/upsert-platform-super-admins.js:12` (проверь, трекается ли `runtime-cjs`; если собирается, пересобирай из источника и убедись, что итог без литерала).
- `era-finance-core/**/upsert-platform-super-admins.ts:6,26-35,44-65`.
- Вызовы: `era-orchestrator/**/prod-init.ts:118-121` (`reset_password` **при каждом запуске**), `seeds/core/platform-super-admins.ts:11-13`, `bootstrap-platform-admins.ts:8-21`, `era-orchestrator/package.json:16`.
- Девять satellite-скриптов `*/prisma/scripts/upsert-ecosystem-demo-user.ts` (auto-service, clinic, construction, crm, fnb-pos, hotel-pms, logistics, retail-pos, wholesale): `password = env || platformSuperAdminBootstrapPassword()` (в clinic `:22-24`) и на `existing` пользователе ниже `:70-80` пароль перезаписывается; проверь по каждому.
- `.env.example:77`; `.github/workflows/design-regression.yml:47-71` (4 литерала: `ECOSYSTEM_DEMO_PASSWORD`, `PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD`, `PLAYWRIGHT_PASSWORD`, `PLAYWRIGHT_CLINIC_PASSWORD`).
- `tools/bootstrap-local.mjs:262,333`; `tools/write-local-credentials.mjs:14,85,116`.
- `era-orchestrator/**/seed-lab-demo-org.ts:18,192`; `packages/era-contracts/src/lab-demo.ts:10-13` (там же `cashierPin`, `waiterPin`, `ownerPassword`).
- Finance-core: `local-mock-seed.ts:260`, `demo-organizations.ts:21,170`, `_load_finance_users.cjs:8`.
- `era-clinic/prisma/load-*-staff.cjs:11`, `era-hotel-pms/prisma/load-*-staff.cjs:5`; `era-fnb-pos/prisma/seed-demo.ts:87`.
- Доки: `docs/SETUP_AND_RUN.md:365`, `docs/SMOKE_ALL_SERVICES.md:122,635,640`, `era-fnb-pos/doc/UAT-SMOKE.md:311`, `era-orchestrator/doc/UAT-SMOKE-RBAC.md:10`, `e2e/design-regression/snapshots/README.md:12`.
- Кандидаты на проверку (может быть то же значение или другое): `era-bank/prisma/seed-demo.ts:19`, `era-bank-dbo/prisma/seed-demo.ts:13`, `scripts/run-mutation-rest.mjs:51`, `scripts/smoke-nest-health.mjs:50`, `era-crm/public/widget.js:2`.
- **Ложное срабатывание:** `packages/satellite-kit/src/auth/password.ts:21` (подстрока в заглушечном hex-хэше). Не менять, но отметить в отчёте.

### 2.2 The default staff PIN

- Фоллбэк `p.pin ?? <literal>` при провижининге сотрудников: `era-clinic/src/lib/staff-provision.ts:210`, `era-hotel-pms/src/lib/staff-provision.ts:80`, `era-retail-pos/src/lib/staff-provision.ts:107`, `era-crm/src/lib/staff-provision.ts:115`, `era-construction/src/lib/staff-provision.ts:113`, и 6-значный вариант `era-fnb-pos/src/lib/staff-provision.ts:79`.
- UI автозаполнение: `era-orchestrator/apps/web/app/workspace/workforce/employments/page.tsx:2379,3054` и placeholder `:3083` (значение уходит в публичные чанки).
- Киоск медсестёр: `apps/clinic-nurse-app/App.tsx:83,446`, `.../MainActivity.kt:145,246,319` (на `:246`/`:319` ещё и **показывается на экране ошибки**), `README.md:17,41`, `eas.json:17`.
- Доки и тесты: `era-clinic/doc/UAT-SMOKE.md:97,99`, `era-clinic/**/DELIVERY-CLINIC.md:235`, `docs/INTEGRATION_SSO_EVENTS.md:378`, `UI-COVERAGE-BOARD.md:590`, `era-construction/doc/UAT-SMOKE.md:125`, hotel `ELEKTRAWEB-LIVE-BRIDGE.md:47`, `extensions/**/README.md:50`, runbook `*-wave-12.md:14` (в имени файла клиентское название; в новые файлы и текст его не копируй), `change-local-password.spec.ts:59`, `workforce-provision.reprovision.spec.ts:13,133`, satellite `staff-provision` spec'и.
- Не трогать, но проверить: `era-lab-connector/internal/core/servicepin/pin_test.go:54,58` (тестовый PIN сервисного пина; замени на генерируемый в тесте, если логика позволяет).
- Шум (не править): CSV-шаблоны, mock `orgNo`, i18n.

### 2.3 Попадание в публичный клиентский бандл

Страница `/login` на app-хосте тянет чанк `/_next/static/chunks/774-*.js` с дефолтным паролем управления. Причина, найденная в коде:

- `packages/era-contracts/src/index.ts:48` содержит `export * from "./lab-demo"` (барель).
- Пакет собирается в **CJS** (`main: dist/index.js`), tree-shaking для `export *` в CJS не работает, `sideEffects:false` не помогает.
- Вход в клиент: `era-orchestrator/apps/web/lib/workforce-satellites.ts:1-9` импортирует из корня `@era/contracts` (и тем самым тащит `ERA_LAB_DEMO` с `ownerPassword`, `cashierPin`, `waiterPin`).
- Автозаполнение PIN на странице employments добавляет второй путь.

### 2.4 PIN в открытом виде в хранилище

- `era-orchestrator/packages/database/prisma/schema.prisma:1303` (`WorkforceEmployment.satelliteStaffPin`, plaintext).
- Запись/чтение: `workforce-provision.service.ts:213-236,468-499,882-915`, `workforce-staff-login.ts:67-113`, `workforce-employments.service.ts:616`, `satellite-events.service.ts:94-99` (BullMQ `removeOnComplete`/`removeOnFail` держит payload с `pin`), `satellite-fanout.worker.ts:101-115,138-141`.
- F&B: `era-fnb-pos/src/**/labor-pin.ts:5-21` (`hashStaffPin` = unsalted SHA-256, четыре цифры подбираются мгновенно), `schema.prisma:772-779` (`StaffRoster.pinHash`).
- Событие: `packages/era-contracts/src/events/hr.events.ts:18` (`pin: z.string().optional()`).
- Проверь также `era-finance-core/**/update-employee.dto.ts:52` (`staffPin`): пишется ли он в БД открыто, отчёт.

### 2.5 CI и примеры окружения

- `*.example` с живыми значениями (по данным DevOps, 12 прод-ключей; **верифицируй отпечатками**, не по памяти): `.env.production.example`, `.env.ci.example`, `.env.example`, `era-hotel-pms/.env.example`, `era-finance-core/env.production.example`, `era-finance-core/docker/stack.local.env.example`, `era-finance-core/docker/migrate-to-stack.env`, остальные `era-*/.env.example`.
- Ключ коннектора: `era-clinic/src/domain/lis/lis-update-dev-private.pem.example`. По v0.4.6 уже должен быть обработан; проверь, что в рабочем дереве нет приватного ключа (`BEGIN ... PRIVATE KEY` в tracked файлах).
- CI-литералы секретных ключей: `.github/workflows/ci.yml:121-125,143`, `qa-pr.yml:68-87`, `design-regression.yml:32-38,47-71`. Если значение совпадает с отпечатком из `*.example`, это прод-значение в CI: замени.

### 2.6 Compose-дефолты секретов (только отчёт и защита, **не ломать прод**)

Корневой `docker-compose.yml` содержит `${KEY:-<default>}` для секретных ключей (`:12,23,138-139,145-155,169-170,225-232,256-275,332-347,379-393` и далее): `ERA_JWT_SECRET`, `PII_ENCRYPTION_KEY`, `PII_BLIND_INDEX_KEY`, `AUDIT_HASH_SECRET`, `ERA_SSO_SHARED_SECRET`, `*_SERVICE_TOKEN`, `*_BRIDGE_SECRET`, `POSTGRES_PASSWORD`, `DATA_HUB_DEV_API_KEYS` и др.
Прод запускается как `docker compose -f docker-compose.yml -f docker-compose.prod.yml` (`docs/DEPLOY_DIGITALOCEAN.md:50-53`, `nightly-smoke.yml:45-53`). Значит, если в прод-`.env` какого-то ключа нет, прод тихо возьмёт публичный дефолт.
Что сделать **сейчас**:
1. Сгенерируй список `file:line KEY defaultLen` (без значений) в отчёт.
2. Для каждого ключа выяснить: переопределён ли он в `docker-compose.prod.yml` как обязательный (`${KEY:?...}`). Выдай в отчёте таблицу "ключ → прод требует явно (да/нет)". Ключи с "нет" пользователь проверит в прод-`.env` сам.
3. Добавь отпечатки этих дефолтов в `known-fingerprints.json` (id `compose-default:*`), чтобы они не появились в других файлах (доки, workflows, `*.example`).
4. **Не** заменяй `:-` на `:?` в корневом compose и **не** меняй `POSTGRES_PASSWORD` (разломает деплой и существующие volumes). Это отдельное решение пользователя.

---

## 3. Work packages

Порядок: WP0, затем WP1-WP10, затем раздел 6 (заслоны). После каждого WP прогоняй `secrets:scan` и фиксируй, сколько находок осталось.

### WP0. Инструменты (раздел 1)
`capture-known-values.mjs`, `known-fingerprints.json`, `check-no-known-secrets.mjs`, тесты. Выполнить Step 0 до WP1.

### WP1. Убрать код-дефолты паролей (bootstrap)
Контракт `packages/satellite-kit/src/platform-super-admin.ts`:
- `platformSuperAdminBootstrapPassword()` **больше не имеет дефолта**. Источник: env `PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD` (длина ≥ 12, иначе ошибка с понятным текстом без значения). Если env пуст:
  - `NODE_ENV=production` (или `ERA_ENV=production`, как принято в репо): **fail fast**, throw.
  - иначе: сгенерируй случайный пароль (`crypto.randomBytes(18).toString("base64url")`), запиши в `tmp/era-local-credentials.md` (уже в `.gitignore:31`; создай/дополни, права владельцу) и верни его. Печатать пароль в stdout нельзя, только путь к файлу.
- То же для `ECOSYSTEM_DEMO_PASSWORD` в девяти satellite-скриптах: env или генерация в local-файл.
- Один общий helper (satellite-kit), его используют все скрипты (orchestrator, finance-core, 9 satellites, seeds), никакого дублирования литералов.
- **Create-only для существующих пользователей:** если пользователь уже есть, **пароль не перезаписывается**. Перезапись только с явным флагом `--reset-password` в argv (не через env), и только вне production без второго подтверждения `--i-know-this-resets-prod`.
- `prod-init.ts:118-121`: убрать `reset_password` по умолчанию. Режим по умолчанию `preserve_password` (создать, если нет; существующих не трогать). Проверь `era-orchestrator/package.json:16` и все места, откуда зовётся `db:prod-init`, чтобы не осталось неявного reset.
- `tools/bootstrap-local.mjs:262,333`, `tools/write-local-credentials.mjs:14,85,116`: пароль генерируется случайно при первом запуске, лежит только в `tmp/era-local-credentials.md`, `.env.example` содержит плейсхолдер. Проверь, что `bootstrap-local` генерирует **все** секретные значения (JWT, PII, токены) случайно, а не пишет литералы.
- `runtime-cjs` копия: см. 2.1.
- Тесты: helper падает без env в production; генерирует и пишет файл вне production; `--reset-password` обязателен для перезаписи; существующий пользователь сохраняет `passwordHash` (мок Prisma).

### WP2. Демо-креды и клиентский бандл
- `packages/era-contracts/src/lab-demo.ts`: убери пароль и PIN из исходника. Тип/структура и **публичные** (не секретные) демо-метаданные остаются. Креды берутся из env (`LAB_DEMO_OWNER_PASSWORD`, `LAB_DEMO_CASHIER_PIN`, `LAB_DEMO_WAITER_PIN`) на стороне **сервера/скриптов** (`seed-lab-demo-org.ts:18,192`), при отсутствии env: генерация в `tmp/era-local-credentials.md`, в production fail fast.
- Вынести серверные демо-креды в **отдельный subpath** `@era/contracts/server` (или `@era/contracts/lab-demo-server`), не в корневой barrel. Из `packages/era-contracts/src/index.ts:48` убрать реэкспорт серверной части. Если `package.json` `exports` его не знает, добавь subpath (ESM и CJS, как принято в пакете).
- `era-orchestrator/apps/web/lib/workforce-satellites.ts:1-9`: импортировать из узкого клиент-безопасного subpath, не из корня. Проверь **все** `apps/web` и `platform-web` и все Next-приложения на клиентские импорты из `@era/contracts` и `@era/satellite-kit` (корень), которые могут вытянуть credential-модули. Список в отчёт.
- Добавь ESLint-правило `no-restricted-imports` (или `import/no-restricted-paths`) для клиентских приложений: запрет `@era/contracts/server`, `@era/satellite-kit/platform-super-admin`, `**/lab-demo-server`. В клиентском коде запрещён также `process.env` для секретов без `NEXT_PUBLIC_` (напомнить в rule).
- Запрет `NEXT_PUBLIC_*` с именем `*PASSWORD*|*SECRET*|*TOKEN*|*PIN*|*KEY*` (кроме заведомо публичных ключей карт и подобных, отмечай в отчёте): добавь в сканер `--generic` проверку по `.env*.example`, `next.config.*`, Dockerfile `ARG`.
- Проверка результата: раздел 6.5 (сканер клиентских чанков после `next build`).

### WP3. Плейсхолдеры в `*.example`
- Для каждого `env-example:*` отпечатка и других секретных ключей в `*.example`: значение заменить на плейсхолдер вида `CHANGE_ME_generate_with_openssl_rand_hex_32` (подбери суффикс по формату: hex_32, base64_32, uuid, password_16; если приложение валидирует формат при старте, плейсхолдер должен быть валидируем **только после** замены, а `bootstrap-local` генерирует настоящее значение).
- Рядом комментарий `# generate: openssl rand -hex 32`.
- `.env.ci.example`: значения CI допустимы только если они **не** совпадают ни с одним отпечатком прод-ключей и явно помечены префиксом `ci-only-`; иначе плейсхолдер.
- Добавь скрипт-проверку `scripts/check-env-example-placeholders.mjs` (или режим `--env-examples` в сканере): в каждом tracked `*.example` секретные ключи обязаны иметь плейсхолдер (маска из 1.1). Выход: `file:line KEY`, без значений. Подключи в `secrets:scan`.
- `.gitignore`: убедись, что игнорируются `.env`, `.env.*` (кроме `*.example`), `tmp/`, `*.pem` (кроме явно разрешённых публичных), `*.key`, `tmp/era-local-credentials.md`.

### WP4. Ключ коннектора
- Если `lis-update-dev-private.pem.example` всё ещё tracked и содержит приватный ключ: удали файл из рабочего дерева (`git rm` НЕ делай, только удаление; коммитит пользователь) и впиши в `.gitignore` `**/*private*.pem*`. Ключи **не перевыпускай** (в этом промпте ротаций нет); публичную часть и проверку подписи не трогай, сверь с тем, что сделано в v0.4.6.
- Вместо файла положи `lis-update-dev-private.pem.example` с инструкцией (`openssl genpkey ...`) без ключа, либо скрипт генерации dev-ключа в `tmp/`. Тесты, которым нужен ключ, генерируют его в рантайме.
- Gitleaks-правило на `-----BEGIN [A-Z ]*PRIVATE KEY-----` (раздел 6.2).

### WP5. Хранить PIN хэшем (expand, backfill, contract)

Цель: открытого PIN нет ни в БД CP, ни в BullMQ, ни в коде; PIN пользователей **те же**, вход работает.

**5a. CP schema (create-only).** Новая миграция `era-orchestrator/packages/database/prisma/migrations/<timestamp>_workforce_staff_pin_hash/` (timestamp позже всех существующих): `ALTER TABLE ... ADD COLUMN "satellite_staff_pin_hash" VARCHAR(255)` и поле `satelliteStaffPinHash String? @map("satellite_staff_pin_hash") @db.VarChar(255)` в модели рядом с `schema.prisma:1303`. Старую колонку `satellite_staff_pin` **не удалять** (contract-фаза отдельным решением позже). Не запускать `migrate`.

**5b. Общий helper (satellite-kit).** `packages/satellite-kit/src/auth/staff-pin.ts` (экспорт из корня и subpath, как принято):
- `hashStaffPin(pin)` через существующий scrypt `hashPassword` (`packages/satellite-kit/src/auth/password.ts:23-28`, формат `salt:hex`).
- `isStaffPinHash(s)` по точному формату хэша (длины из password.ts, выясни).
- `resolveStaffSecret({ pin, pinHash })` → `{ passwordHash }`: сначала валидный `pinHash`; иначе хэширует `pin`; иначе бросает `StaffPinRequiredError` (HTTP 400, код `PIN_REQUIRED`). **Никакого дефолта.**
- `validateNewStaffPin(pin)`: политика только для **новых** вводов: длина 4..32 (как сейчас), без одного повторяющегося символа, без возрастающих/убывающих последовательностей из 4+ символов, не из короткого blocklist (дефолтные значения из отпечатков **не** хардкодь: проверяй через отпечатки `staff-pin-default-*` из `known-fingerprints.json` или через список общих слабых PIN без значений проекта). Существующие PIN не валидировать и не отклонять.
- `generateStaffPin(length=6)` на `crypto.randomInt`.

**5c. Контракт события.** `packages/era-contracts/src/events/hr.events.ts:8-26`: добавь `pinHash: z.string().regex(<формат scrypt>).optional()`; `pin` оставь `optional`, но с JSDoc `@deprecated plaintext; accepted only for already-queued events`. Не ломай существующие `isSatelliteStaffProvisioned`.

**5d. CP write/emit.**
- `workforce-provision.service.ts:213-236,468-499`: при вводе PIN оператором: `validateNewStaffPin`, пишем **только** `satelliteStaffPinHash = hashStaffPin(pin)`, `satelliteStaffPin = null`. PIN, введённый оператором, нигде не сохраняется открытым и не логируется.
- `:882-915` (emit `STAFF_PROVISIONED`): payload несёт `pinHash`, **не** `pin`. Источник: свежий хэш из текущего запроса, иначе сохранённый `satelliteStaffPinHash`, иначе (не бэкфильлено) хэш на лету от legacy `satelliteStaffPin`, иначе `PIN_REQUIRED` (без fallback). Reprovision без нового PIN переотправляет сохранённый хэш: эффективный PIN в сателлите прежний.
- `workforce-staff-login.ts:67-113`: убери всё, что нормализует/возвращает открытый PIN наружу; логин CP по PIN (если есть) сверяется с `satelliteStaffPinHash` через `verifyPassword`, с fallback на legacy plaintext только пока колонка не обнулена (после backfill ветка мертва; помети `TODO(contract)` без даты).
- `satellite-events.service.ts:94-99` и `satellite-fanout.worker.ts:101-115,138-141`: для job'ов с `STAFF_PROVISIONED` поставить `removeOnComplete: { age: 3600 }`, `removeOnFail: { age: 86400 }`. Проверь `satellite-events.service.ts:~105` (`upsertFromEvent`): не сохраняет ли `pin` из payload; если да, не сохранять.
- Ответы API и логи (Pino/audit): убедись, что `pin`/`pinHash` редактируются (redact paths), в audit payload открытого PIN нет.

**5e. Satellites** (clinic `era-clinic/src/lib/staff-provision.ts:203-215`, hotel `:73-85`, retail `~:100-110`, crm `:108-120`, construction `:106-118`, fnb `:61-100`):
- Заменить `p.pin ?? <literal>` на `resolveStaffSecret(p)`. Нет pin/pinHash: для **нового** пользователя `PIN_REQUIRED`; для **существующего** (смена роли, реактивация) пароль не менять.
- F&B: `labor-pin.ts:5-21` `pinMatches` принимает оба формата (legacy sha256 hex 64 символа и scrypt), **upgrade-on-login**: после успешной проверки legacy хэша перезаписать scrypt-хэшем; обновить вызовы в `auth_pin.ts:~69-75`, `labor_clock.ts:~30`, `labor_roster.ts:~82` (новая установка PIN → scrypt). Убедиться, что `pinFailCount`/блокировка в F&B реально применяется в `auth_pin`; если нет, добавить (5 попыток, блок 5 минут), без изменения схемы, если возможно.
- Старые sha256-PIN в БД F&B остаются валидными до первого входа.

**5f. Backfill (не запускать).** `era-orchestrator/packages/database/prisma/scripts/backfill-staff-pin-hash.ts`:
- По умолчанию dry-run, запись только с `--apply`. Батчи по 200. Для каждой записи с `satelliteStaffPin IS NOT NULL AND satelliteStaffPinHash IS NULL`: посчитать хэш, **проверить** `verifyPassword(plain, hash) === true`, записать хэш и обнулить `satelliteStaffPin` в одной транзакции.
- Идемпотентен. Печатает только счётчики (`total/migrated/skipped/failed`), никогда PIN и не id сотрудников с PIN.
- Скрипт в `package.json` orchestrator: `db:backfill-staff-pin-hash`. Не запускай.

**Порядок деплоя (пиши в отчёт и в `docs/`):** 1) satellites (принимают `pinHash`, не требуют `pin`), 2) CP код + миграция, 3) `backfill-staff-pin-hash --apply`, 4) вручную DevOps: очистить старые job'ы Redis со старым `pin` (очереди `satellite-events`/fanout, найти точные имена в коде).

**5g. UI** (`apps/web/app/workspace/workforce/employments/page.tsx:2379,3054,3083`, найди и аналогичные места в agency portal):
- Убрать автозаполнение и значение в placeholder. Placeholder нейтральный, через i18n.
- Кнопка "Сгенерировать PIN": `crypto.getRandomValues`, 6 цифр, пользователь видит значение один раз и копирует.
- Подсказка по политике; ошибка слабого PIN понятна.
- i18n AZ/RU/EN: `staffPin.generate`, `staffPin.hint`, `staffPin.weak` (подбери имена по существующему namespace).

**5h. Киоск `apps/clinic-nurse-app`** (`App.tsx:83,446`, `MainActivity.kt:145,246,319`, `README.md:17,41`, `eas.json:17`):
- Убрать литерал PIN из исходников, README и eas.json. Новый вход сборки: `EXPO_PUBLIC_KIOSK_PIN_HASH` (формат `pbkdf2-sha256$<iter>$<saltHex>$<hashHex>`) и для Android `-PadminPinHash` / `BuildConfig.ADMIN_PIN_HASH`. Проверка PIN: PBKDF2 (в Kotlin `SecretKeyFactory`, в JS доступной в проекте криптографией; если нужной нет в зависимостях и нельзя добавить без install, оставь сравнение с `process.env`-значением из EAS secret и напиши это ограничение в отчёт; значение в репо в любом случае не хранится).
- Экран ошибки `MainActivity.kt:246,319` **не показывает** PIN никогда.
- Скрипт `apps/clinic-nurse-app/scripts/make-pin-hash.mjs`: читает PIN из stdin/ENV, печатает только хэш. Для сохранения **того же** PIN: `capture-known-values` пишет локально `tmp/secrets-scrub/kiosk-pin-hash.txt` (хэш текущего PIN) для пользователя; в отчёте скажи путь, не содержимое.
- Rate limit: 5 неверных вводов, пауза 60 с (JS и Kotlin).
- Честная оговорка в README: хэш внутри APK всё равно подбираем офлайн, выигрыш в том, что открытого PIN нет в репо и на экране.
- Уже установленные планшеты продолжают работать со старым APK; новый APK нужен только при следующей сборке.

### WP6. Throttling и lockout логина (orchestrator)
Факты: `ThrottlerModule` подключён, но `ThrottlerGuard` **не** зарегистрирован как `APP_GUARD` (`era-orchestrator/apps/api/src/app.module.ts:6,52-54,87-92`), значит все `@Throttle` (`auth/auth.controller.ts:16-20` и др.) **не работают**. В `main.ts:22-30` нет `trust proxy`, а перед API стоит Traefik (IP клиента неверный).
Не включай глобальный `APP_GUARD` (он заденет внутренние сервисные вызовы). Сделай:
- `AuthRateLimitService` (Redis через уже используемый клиент, с in-memory fallback при недоступности Redis; без новых зависимостей) и `AuthRateLimitGuard` только на **аутентификационных** эндпоинтах: `auth.controller.ts` login (и refresh, если применимо), `agency-portal.controller.ts:58-62` (+ set-password, `agency-portal.service.ts:236-252`), `buyer-portal.controller.ts:68` (+ set-password). Найди все публичные эндпоинты входа и установки пароля, список в отчёт.
- Лимиты (по счётчику **неудач**, окно 15 минут): email+IP 8; email 20; IP 60. Для открытых `set-password`: 10 на IP и 5 на токен/email. При превышении 429, `Retry-After`, одинаковое тело и время ответа для неизвестного email и неверного пароля (без user enumeration). Успешный вход сбрасывает счётчик email+IP, но не IP.
- `app.set("trust proxy", <N hops>)` в `main.ts`, N возьми из конфигурации Traefik в репо (`docker-compose*.yml`, Traefik labels); если неясно, env `TRUST_PROXY_HOPS` с дефолтом 1.
- Lockout только временный (счётчик в Redis), без изменений схемы, существующие пароли и PIN не затрагиваются.
- Audit: событие `AUTH_LOGIN_THROTTLED` в существующий audit-механизм, в entity id только `sha256(email).slice(0,16)`, не сам email.
- Тесты (Jest/vitest, `--maxWorkers=2`): лимиты, сброс, 429 headers, одинаковый ответ, fallback без Redis, `X-Forwarded-For` при trust proxy, отсутствие утечки значения пароля в логах и audit.
- Сателлиты и finance-core: отдельно **не** меняй. В отчёте перечисли их логин-эндпоинты без лимита.

### WP7. Тесты и Playwright без реальных дефолтов
- `.github/workflows/design-regression.yml:47-71`: убери четыре литерала. Шаг "Generate per-run credentials": `PW="$(openssl rand -base64 24)"`, `echo "::add-mask::$PW"`, экспорт в `$GITHUB_ENV` для всех четырёх переменных и для bootstrap. Сидер поднимает пользователя с этим паролем, тесты читают те же env.
- `e2e/design-regression/**` helpers: пароль только из env, нет env, то явная ошибка (без дефолта). Обнови `e2e/design-regression/snapshots/README.md:12`.
- Unit/e2e тесты: `change-local-password.spec.ts:59`, `workforce-provision.*.spec.ts`, satellite `staff-provision` spec'и: значения генерируются в тесте (`crypto.randomBytes`, `generateStaffPin`), не литералы-дефолты.
- CI-литералы (`ci.yml:121-125,143`, `qa-pr.yml:75-87`): оставить только если они не совпадают ни с одним отпечатком **и** явно тестовые; предпочтительно сгенерировать в первом шаге job'а.
- Хэш-тестовые векторы с литералами помечай `secrets-scan:allow <причина>`.

### WP8. Доки
Все доки из 2.1 и 2.2: вместо значения писать "the management password set via `PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD`" / "the staff PIN set by the administrator (use Generate PIN)". `docs/INTEGRATION_SSO_EVENTS.md:378` перепиши под новую модель (`pinHash`, нет дефолта). Добавь `docs/SECRETS_POLICY.md` (короткая политика: что где хранится, плейсхолдеры, как генерировать, как работают сканеры, порядок деплоя WP5, **оговорка про git history и публичные образы**).

### WP9. Широкий скан неизвестных хардкодов
Запусти `secrets:scan --generic` и обработай находки. Для каждого `file:line key len`: если это реальный секрет, вынеси в env/генерацию; если нет, добавь `secrets-scan:allow <причина>` или правку паттерна. Кандидаты из прочтения: `scripts/run-mutation-rest.mjs:51`, `scripts/smoke-nest-health.mjs:50`, `tools/write-local-credentials.mjs:116`, `era-bank-dbo/prisma/seed-demo.ts:13`, `era-bank/prisma/seed-demo.ts:19`, `era-crm/public/widget.js:2` (в публичном виджете проверь, не секрет ли `data-secret` в комментарии), URL с встроенным паролем (`postgres://user:pass@` и подобные) в `scripts/ci-prepare-finance-database.sh:9`, `.github/workflows/ci.yml:83,119,222`, `qa-pr.yml:68-83`, `design-regression.yml:32,38`, `era-finance-core/.github/workflows/ci.yml:14`, `era-finance-core/docker/migrate-to-stack.env:3`, Dockerfiles (`era-orchestrator/Dockerfile:33`, `era-finance-core/Dockerfile:37` и др.: это обычно build-time заглушки `DATABASE_URL`; убедись, что без реальных секретов, при необходимости `ARG` без значения). Личный e-mail владельца в дефолтах/комментариях (`upsert-ecosystem-demo-user.ts:4` и т.п.) не секрет: **только отчёт**, не править.
Таблицу решений положи в отчёт (id, file:line, решение).

### WP10. Правила Cursor `.cursor/rules/05-no-secrets.mdc`
Frontmatter: `description: No real passwords, PINs, tokens or keys in the repo. Always on.`, `alwaysApply: true`. Требования линтера (`scripts/lint-cursor-rules.mjs`): ≤ 120 строк, backticked пути должны существовать, `npm run` скрипты должны существовать, уникальное описание, ровно один из alwaysApply/globs/description. После создания прогони lint правил из root `package.json`.
Содержание (кратко, императивно, по-английски):
- Never put a real password, PIN, token, API key, private key or connection string with credentials in code, docs, fixtures, examples, workflow files or comments. Use placeholders (`CHANGE_ME_generate_with_openssl_rand_hex_32`).
- No default passwords or PINs in code: read from env or generate at runtime; fail fast in production; generated local credentials go only to `tmp/era-local-credentials.md` (git-ignored).
- Seeds and bootstrap are create-only for existing users (never overwrite a password without an explicit `--reset-password`).
- Tests and Playwright generate or read secrets from env at runtime; never reuse a real value.
- Client bundles (Next `apps/web`, `platform-web`, Expo) must never import credential modules or read non-`NEXT_PUBLIC_` env; do not import `@era/contracts` root server-only parts into client code.
- PINs are stored hashed; plaintext PIN is never persisted, logged, queued or returned by API.
- Never print secret values in chat, logs, PR text or reports: report only `file:line` and fingerprint id.
- Run `npm run secrets:scan` before finishing; `secrets-scan:allow` only for non-secret test vectors with a reason.
- Never edit `.env*` with real values; do not commit.
Добавь ссылку/упоминание в `.cursor/skills/era-git-ship/SKILL.md` (шаг prepush теперь включает секрет-сканы).

---

## 4. Что НЕ делать
- Не менять существующие пароли, PIN, хэши в БД, прод-секреты, JWT/PII ключи.
- Не вводить forced change, `mustChangePassword`, инвалидацию сессий.
- Не менять `POSTGRES_PASSWORD` и `:-` дефолты в корневом compose (раздел 2.6).
- Не перевыпускать ключи коннектора.
- Не удалять колонку `satellite_staff_pin`.
- Не править старые миграции, не запускать backfill/seed/migrate.
- Не делать `git rm`/commit/push/ветки, не переписывать историю.
- Не печатать значения (раздел 0).

---

## 5. Тесты (кратко, список обязателен)
1. `scripts/__tests__/check-no-known-secrets.test.mjs` (WP0) и тест плейсхолдер-проверки `*.example` (WP3).
2. satellite-kit: `resolveStaffSecret` (pinHash, pin, ничего → `PIN_REQUIRED`), `validateNewStaffPin`, `generateStaffPin`, bootstrap-password helper (WP1).
3. CP: provision с PIN хранит хэш и не хранит открытый; emit несёт `pinHash`, не `pin`; reprovision без нового PIN переотправляет хэш; без PIN и без хэша `PIN_REQUIRED`; backfill (dry-run/apply/idempotent/verify перед обнулением) на мок-Prisma.
4. Satellites (clinic, hotel, retail, crm, construction, fnb): новый сотрудник без PIN → `PIN_REQUIRED`; с `pinHash` → `passwordHash` равен пришедшему; существующий без PIN → пароль не меняется. F&B: legacy sha256 PIN проходит и апгрейдится, scrypt проходит, неверный не проходит.
5. WP6 лимитер (раздел WP6).
6. UI: employments без автозаполнения; Generate PIN даёт 6 цифр; i18n ключи есть во всех трёх языках (существующий i18n-тест/скрипт).
7. Сканер клиентских чанков (раздел 6.5): unit-тест на синтетических чанках.

---

## 6. Заслоны (guard rails)

### 6.1 `.cursor/rules/05-no-secrets.mdc`: WP10.

### 6.2 `.gitleaks.toml` (root)
- `[extend] useDefault = true`.
- `[allowlist] paths`: `node_modules/`, любые Windows npm-cache каталоги из репо, `package-lock.json`, `.next/`, `dist/`, `build/`, `coverage/`, `playwright-report/`, `**/generated/**`, i18n каталоги (`i18n-default-catalog-data.json` и аналоги), фикстуры VOEN/налоговых номеров (определи по `git grep` текущие срабатывания gitleaks-подобных паттернов; без шума).
- Кастомные правила **по классам**, значения не вписывать:
  - `era-hardcoded-credential-literal`: имя ключа `(pass(word|wd)?|pwd|passphrase|pin|secret|api[_-]?key|private[_-]?key|token)` (с префиксами/суффиксами) плюс `:`/`=` плюс литерал ≥ 4 символов, исключая `process.env`, `${`, `os.Getenv`, `secrets.`, плейсхолдеры `CHANGE_ME|<...>|your-|example|xxx`.
  - `era-private-key-pem`: `-----BEGIN [A-Z ]*PRIVATE KEY-----`.
  - `era-credentials-in-url`: `(postgres(ql)?|mysql|redis|amqp|mongodb)://[^/@\s:]+:[^@\s$\{<]{3,}@` с allowlist плейсхолдеров и CI service containers (без реальных значений).
- Точные известные значения ловит `check-no-known-secrets.mjs` (1.2), не gitleaks. Опиши это в комментарии `.gitleaks.toml`.
- Если gitleaks на ПК нет, **не устанавливай**. Проверь конфиг тем, что парсится как TOML и что CI-job (6.4) его использует; локальный gate закрывает Node-сканер.

### 6.3 Prepush
`scripts/era-ship-prepush.mjs` (`:38-58` список шагов, `:270-282` satellite-kit export gate, `:298-313` итог): добавь шаги после export gate:
1. `node scripts/check-no-known-secrets.mjs` (fingerprint + generic; если есть local-файл, ещё exact).
2. `gitleaks detect --no-git --config .gitleaks.toml --redact --no-banner` **если `gitleaks` найден в PATH**, иначе предупреждение; с `ERA_REQUIRE_GITLEAKS=1` отсутствие `gitleaks` фейлит шаг.
Хук `.githooks/pre-push` и `.cursor/skills/era-git-ship/scripts/era-ship.ps1:60-61` уже вызывают prepush, отдельной правки не требуют (проверь). Обнови текст `.cursor/skills/era-git-ship/SKILL.md` перечнем gate'ов. Скрипты без секретных значений в выводе.

### 6.4 CI
- `.github/workflows/security-sast.yml:19-32`: job gitleaks сейчас **неблокирующий**. Сделай блокирующим (убери `exit 0`/`continue-on-error`), `--no-git --config .gitleaks.toml --redact`, триггеры: pull_request в `dev` и `master`, push в них.
- Новый job `secrets-scan` в `.github/workflows/ci.yml` (запускается всегда, не зависит от "Decide CI scope"): `node scripts/check-no-known-secrets.mjs`, `node --test scripts/__tests__`, проверка `*.example`. Сделай его required check (опиши в доке, что пользователю включить в Branch protection).
- После `next build` во всех job'ах, где он есть (orchestrator `ci.yml:59-76`, finance `:210-215`, satellite matrix `:253-303`): `node scripts/check-client-bundle-secrets.mjs <папки .next/static и .next/server/app>`; провал = красный job.

### 6.5 Сканер клиентских чанков `scripts/check-client-bundle-secrets.mjs`
- Принимает каталоги, обходит `*.js`, `*.mjs`, `*.html`, `*.json`, `*.map`.
- Fingerprint-режим (CI): токенизирует строковые литералы и сверяет с `known-fingerprints.json` (для коротких значений только литералы целиком в кавычках, включая экранированные `\"..\"`). Local-режим добавляет exact по `known-values.json`.
- Generic-режим: литералы вокруг имён `password|pin|secret|token|apiKey` с присваиванием; отчёт `file:line:col key=<name>`.
- Выводит `file:line:col id=<id>`, значения не печатает; exit 1 при находке. Тест на синтетических чанках.
- `package.json`: `check:client-bundle`.

---

## 7. История и образы (напоминание)
Эти правки чистят HEAD. Старые коммиты и опубликованные публичные образы GHCR сохраняют прежние значения. Отдельный шаг пользователя: сделать репозиторий и GHCR приватными. Не обещай в `docs/SECRETS_POLICY.md` ничего сверх этого.

---

## 8. Gates (в конце, честно, без подгонки)

Запускай с `--maxWorkers=2` (jest/vitest) и по очереди, не параллельно. Если шаг не удалось выполнить из-за ресурсов или отсутствия зависимостей, пиши `NOT RUN` и причину.

1. `node scripts/check-no-known-secrets.mjs` (fingerprint + generic) должен быть **чистым**; затем `--local`/exact с `tmp/secrets-scrub/known-values.json`: **0 находок**.
2. `node --test scripts/__tests__`.
3. `npm run ship:prepush` (или текущий аналог в root `package.json`).
4. Lint правил Cursor (скрипт из root `package.json`, `lint-cursor-rules`).
5. ESLint по изменённым пакетам; typecheck по изменённым пакетам (`tsc --noEmit`, без сборки всего монорепо).
6. Unit-тесты **только затронутых** пакетов: satellite-kit, era-contracts, orchestrator api (workforce, auth, rate-limit), clinic/hotel/retail/crm/construction/fnb (staff-provision), nurse app lint. `--maxWorkers=2`.
7. Один локальный `next build` для `era-orchestrator/apps/web` (ничего другого одновременно, `NODE_OPTIONS=--max-old-space-size=4096`), затем `node scripts/check-client-bundle-secrets.mjs era-orchestrator/apps/web/.next` должен дать **0 находок** по всем отпечаткам (в частности `mgmt-default`, `staff-pin-default-*`, `lab-demo-*`). Если build не вышел по ресурсам: `NOT RUN` и убедись, что CI-шаг 6.4 есть.
8. `git status --short`: перечень изменённых и новых файлов; убедись, что в диффе нет значений (`git diff` не показывай целиком, прогоняй через сканер).
9. `git check-ignore` для `tmp/secrets-scrub/known-values.json` и `tmp/era-local-credentials.md`.

## 9. Отчёт (по-русски, коротко)

Верни:
1. Таблицу WP0-WP10: статус (сделано/частично/NOT RUN) и ключевые файлы.
2. Список id отпечатков и сколько `file:line` было до и после (без значений).
3. Что было в клиентском бандле и какой импорт убран; результат сканера чанков.
4. Таблицу compose-дефолтов (2.6): ключ, прод требует явно (да/нет).
5. Список публичных эндпоинтов входа/установки пароля и лимиты, которые на них поставлены; логин-эндпоинты без лимита (satellites, finance-core).
6. Порядок деплоя WP5 (satellites, CP, backfill, чистка Redis) и что запускает пользователь.
7. Расхождения с этим документом и то, что не удалось проверить.
8. Вывод gate'ов (команда и итог, ошибки целиком, без значений).
9. Явно: нигде не напечатаны значения; `tmp/secrets-scrub/` существует локально и не в git; ничего не закоммичено и не запущено (migrate, backfill, seed).
