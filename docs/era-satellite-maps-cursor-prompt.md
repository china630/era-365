# ERA: карточки сателлитов и скоуп для закреплённых облачных агентов

> Для Cursor. Исполни целиком, **без коммитов** (`git add` / `git update-index` разрешены, `commit/push/branch/stash/reset` — нет). Чат по-русски; код, комментарии, repo-доки — по-английски.
> Основание: Чингиз переходит на гибрид «локальный Cursor + облачные агенты», по одному закреплённому агенту на сателлит (clinic, hotel, F&B, finance, CRM…). Агент продолжается ответами в том же треде, поэтому ему нужна **короткая карточка** вместо обхода всего дерева, и **жёсткие границы**, чтобы агент клиники не лез в отель.
> Это **отдельный** промпт. Облачное окружение (`.cursor/environment.json`, Dockerfile, hooks, AGENTS.md) — в соседнем `era-cloud-agent-env-cursor-prompt.md`; здесь его не трогай и не дублируй. Порядок: можно в любом, но `scripts/cloud/era-scope-check.mjs` из П4 запускается внутри облачного окружения, а AGENTS.md (создаёт соседний промпт) ссылается на `docs/agent-cards/`.

## 0. Что уже есть (проверено в `dev` fb054d104, не переделывай)

- `docs/module-maps/*.md` — 17 длинных карт (clinic **58 KB**, hotel-pms 41 KB, orchestrator 32 KB, finance-core 14 KB; `bank-core.md` — заглушка 131 B). Это справочник, а не стартовая страница: агент не должен читать 58 KB, чтобы начать работу.
- `.cursor/rules/satellites/*.mdc` — 17 тонких правил с `globs` и строкой «read module map before edit». Их читает линтер `scripts/lint-cursor-rules.mjs`.
- `.cursor/skills/era-git-ship/manifests.yaml` — границы «бакетов» по путям (scopes + satellites + `never_commit`). Это источник истины для путей владения, не изобретай свой список.
- `docs/ECOSYSTEM_URLS.md` — таблица портов (SSOT). Внутри контейнера public-порт 3201–3211, Nest = 10000+порт, Next = 20000+порт.

## 1. Найденные ошибки (исправить в П2)

Порты в `.cursor/rules/satellites/*.mdc:8` разошлись с `docs/ECOSYSTEM_URLS.md` (строки 111–130 и 134) — агент по такой строке поднимет не тот порт:

| Правило | В правиле | Должно быть (ECOSYSTEM_URLS) |
|---|---|---|
| `retail.mdc` | 3205 | **3204** |
| `logistics.mdc` | 3207 | **3205** |
| `construction.mdc` | 3208 | **3206** |
| `crm.mdc` | 3210 | **3207** |
| `auto-service.mdc` | 3209 | **3208** |
| `wholesale.mdc` | 3206 | **3209** |

Верны: hotel 3201, fnb 3202, clinic 3203, finance 4100, orchestrator 4000. У `bank.mdc`, `bank-dbo.mdc`, `data-hub.mdc` стоит «see docs/…» — подставь числа (bank 3210, bank-dbo 3211, data-hub 4200; bank-core API 4300; finance web 3100; orchestrator web 3000). Проверь по самому файлу `docs/ECOSYSTEM_URLS.md`, а не по этой таблице, если они вдруг разойдутся.

## 2. Правила

- Без коммитов. `.env*` не открывать и не печатать, только `.env.example`. Без хардкода клиента (никаких «Nafta», org id, e-mail, телефонов).
- Ничего не придумывать: каждое утверждение в карточке сверяй с кодом (`package.json`, `prisma/schema.prisma`, `nest/`, `app/`, `messages/`, `__tests__/`). Не нашёл — не пиши.
- Не дублировать длинные карты: карточка ссылается на разделы карты, а не копирует их.
- Не трогай `.github/`, `docker*`, `.cursor/hooks*`, `.cursor/environment.json`, `AGENTS.md` (зона соседнего промпта и DevOps).
- ПК: максимум 2 воркера; без Docker, БД, `next build`. Что не запускается — `NOT RUN: <причина>`.

## 3. Что сделать

### П1. Карточки `docs/agent-cards/<id>.md` (по одной на модуль)

Идентификаторы и каталоги (берутся из `manifests.yaml` и дерева): `orchestrator` (`era-orchestrator`), `finance` (`era-finance-core`), `data-hub` (`era-data-hub`), `bank-core` (`era-bank-core`), `hotel` (`era-hotel-pms`), `fnb` (`era-fnb-pos`), `clinic` (`era-clinic`), `retail` (`era-retail-pos`), `logistics` (`era-logistics`), `construction` (`era-construction`), `crm` (`era-crm`), `auto-service` (`era-auto-service`), `wholesale` (`era-wholesale`), `bank` (`era-bank`), `bank-dbo` (`era-bank-dbo`), `lab-connector` (`apps/era-lab-connector`), `shared-packages` (`packages/*`). Плюс `docs/agent-cards/README.md` (индекс + шаблон запуска из П5).

Каждая карточка **не длиннее 70 строк**, на английском, строго по шаблону (заголовки обязательны, линтер П3 их проверяет):

```markdown
# <id> agent card
<!-- agent-scope
owns:
  - era-clinic/**
shared_read_only:
  - packages/satellite-kit/**
  - packages/era-contracts/**
allow_with_note:          # allowed only if the task says so; the PR must call it out
  - docs/module-maps/clinic.md
  - docs/acceptance/**
-->
## Identity
dir · public port · Nest/Next internal ports · database name (compose) · one-line role
## Owns
Top-level source dirs actually present (app/, src/, nest/, prisma/, messages/, __tests__/, scripts/) with one line each.
## Never touch
Other satellites, `packages/*` (unless allow_with_note), `.github/`, `docker*`, `.cursor/hooks*`, deploy/server scripts, any `.env*`.
## Entry points
Route groups, Nest modules, Prisma models (names only, no dump), i18n files.
## Contracts
What it consumes from orchestrator/MDM/finance (endpoints, events, kit modules) and what it publishes. Link to the ADR, not a copy.
## Commands
Exact commands from this package's package.json, as used by CI (`ci.yml`): install, generate, test, lint, build, mocked UI project. PC limits and cloud env profile (`finance|build|clinic|none`, see AGENTS.md).
## Invariants
3-7 bullets that are specific to this satellite (take them from its module map, keep the ones that break builds or tenants).
## Pitfalls
Known traps with file:line (paused in `scripts/ci-cd-pause.mjs`, nest tsconfig exclude, tests that import removed Next routes, etc.).
## Long map
`docs/module-maps/<file>.md` + the 3-5 section titles worth opening for typical tasks.
```

Правила наполнения:
- `owns` берётся из `manifests.yaml` (`dir`/`paths`), `shared_read_only` — из реальных `file:` зависимостей `package.json` (`@era/satellite-kit`, `@era/contracts`, …) и `packages/*`, которые модуль импортирует.
- Для `shared-packages` карточка наоборот: `owns: packages/**`, и в Pitfalls — порядок сборки из `scripts/ci-build-packages.sh` и что менять публичный API пакета нельзя без правки всех потребителей (перечисли их).
- Для `lab-connector`: Go + Wails, GTK/WebKit нужны для `go vet ./...`, mocked UI на Vite 9245 с `VITE_MOCK=1`, снапшоты `e2e/mocked/snapshots/lab-connector/<platform>/` (если соседний промпт `era-full-test-fixes` уже ввёл `{platform}`; иначе опиши текущее состояние).
- `bank-core.md` в `docs/module-maps/` — 131 B заглушка: карточку `bank-core` собери по коду, а в Long map честно напиши, что карты нет. Саму заглушку не расширяй.
- Паузы: в Pitfalls отмечай каталоги, которые стабятся в `scripts/ci-cd-pause.mjs` (logistics, construction, auto-service, wholesale, bank, bank-dbo на момент написания; бери актуальный список из файла).

### П2. Починить тонкие правила `.cursor/rules/satellites/*.mdc`

- Порты из §1 (проверь по `docs/ECOSYSTEM_URLS.md`).
- Первая содержательная строка каждого правила: «Read `docs/agent-cards/<id>.md` first; open the long module map only for the sections it lists.» Остальные строки не раздувай: правило ≤ 25 строк, `globs` прежние.
- В «Never» добавь одну строку: «Stay inside the paths in the card's `agent-scope` block; changes outside go in the PR description as a flagged exception.»
- Эти правила попадают в линтер: `backticked docs paths exist`, `read before edit`. После правок `npm run lint:cursor-rules` должен быть зелёным (если линтер требует ссылку на `docs/module-maps/<x>.md` с «before edit» — сохрани её рядом со ссылкой на карточку).

### П3. Линтер карточек `scripts/lint-agent-cards.mjs` (+ тесты)

Новый скрипт (ESM, без зависимостей, по образцу `lint-cursor-rules.mjs`), `npm run lint:agent-cards`, тесты `scripts/__tests__/lint-agent-cards.spec.mjs` (`node:test`). Проверки (ошибка = exit 1):
1. Для каждого `dir` из `manifests.yaml → satellites`, плюс `orchestrator`, `finance`, `data-hub`, `bank-core`, `lab-connector`, `shared-packages` есть карточка.
2. Карточка ≤ 70 строк, есть все 9 заголовков и блок `<!-- agent-scope ... -->` с `owns` (≥ 1 запись).
3. Каждый путь из `owns`/`shared_read_only`/`allow_with_note` (без `**`) существует в репозитории.
4. Порт в карточке и в соответствующем `.cursor/rules/satellites/*.mdc` совпадает с таблицей `docs/ECOSYSTEM_URLS.md` (ловит ошибки из §1).
5. Каждая команда вида `npm run <x>` в секции Commands существует в `package.json` этого пакета (или корневом).
6. Нет секретоподобных строк: пароль/токен/ключ/e-mail/телефон (простые регулярки; в тестах — позитивный и негативный кейс).
Подключи в те же quality-gates, что и `lint:cursor-rules` (`scripts/era-ship-prepush.mjs`, `scripts/run-quality-gates.mjs` — посмотри, где перечислены; **не** правь `.github/workflows/*`, DevOps добавит шаг в CI сам: перечисли в отчёте точную строку для `ci.yml`).

### П4. Проверка скоупа `scripts/cloud/era-scope-check.mjs` (+ тесты)

```
node scripts/cloud/era-scope-check.mjs --card clinic [--base origin/dev] [--allow-shared]
```
Читает блок `agent-scope` из `docs/agent-cards/<id>.md`, берёт `git diff --name-only <base>...HEAD` (+ незакоммиченные и untracked), сопоставляет с glob'ами (`**`, `*`). Вывод по группам: `owned` / `shared_read_only (VIOLATION unless --allow-shared)` / `allow_with_note` / `outside (VIOLATION)`. Exit 1 при нарушениях; в конце строка `scope: OK` или список файлов. Без зависимостей, чистый `node:` + `git` (`execFileSync`, без shell). Тесты на временном git-репозитории (`fs.mkdtempSync`): свой файл, чужой сателлит, shared пакет, `docs/` из `allow_with_note`, новый untracked файл, glob-крайние случаи, CRLF-пути Windows (`\` → `/`).
Скрипт должен работать и на Windows ПК (Мика/Чингиз могут запускать локально), и в Linux.

### П5. Шаблон запуска закреплённого агента (`docs/agent-cards/README.md`)

В README: индекс карточек (таблица id → dir → порт → карточка → карта) и **готовый шаблон первого сообщения** облачному агенту, на английском, с плейсхолдерами `<id>` и `<task>`:
1. Title: `ERA · <id>`.
2. «You are the pinned agent for `<id>`. Read `AGENTS.md` (Cursor Cloud section), `.cursor/rules/00-era-core.mdc`, then `docs/agent-cards/<id>.md`. Do not read other satellites. Open the long module map only for sections the card lists.»
3. «Branch `cursor/<id>-<topic>` from `origin/dev`; PR into `dev`. Before the PR run `node scripts/cloud/era-scope-check.mjs --card <id>` and the commands from the card's Commands section. Report per `01-era-dod` with real output; `NOT RUN: <reason>` for the rest.»
4. «Task: `<task>`.»
5. Как продолжать: отвечать в тот же тред (контекст сохраняется), после 7 дней без активности подписка гаснет — тогда запускать нового агента тем же шаблоном (карточка заменяет повторное чтение дерева).

### П6. Документация

- `docs/DOC_UPKEEP_MAP.md`: строка «new route/Nest module/Prisma model → update `docs/agent-cards/<id>.md` Entry points; port change → card + rule + `ECOSYSTEM_URLS.md`».
- `.cursor/rules/70-architecture-boundaries.mdc` не трогай. В `00-era-core.mdc` (раздел «Where things are») добавь **одну** строку: `Agent cards: docs/agent-cards/<satellite>.md (start here, short).` — файл ограничен 150 строками вместе с 01; проверь линтером.

## 4. Не делать

- Не переписывать и не сокращать `docs/module-maps/*`, не переносить из них содержимое.
- Не создавать `AGENTS.md`, `.cursor/environment.json`, Dockerfile, hooks — это соседний промпт.
- Не менять `.github/`, `package.json` зависимостей, миграции, код сателлитов.
- Не вводить новые «скоупные» правила, дублирующие `70-architecture-boundaries`.

## 5. Gates (по очереди, 2 воркера)

1. `npm run lint:agent-cards` — PASS; сломай один порт в карточке намеренно и покажи FAIL, затем верни (в отчёте вывод обоих запусков).
2. `node --test scripts/__tests__/lint-agent-cards.spec.mjs scripts/__tests__/lint-cursor-rules.spec.mjs`.
3. `npm run lint:cursor-rules`.
4. `node scripts/cloud/era-scope-check.mjs --card clinic --base origin/dev` на текущем дереве: должен отнести ваши правки к `outside`/`allow_with_note` и вернуть exit 1 (так и задумано — покажи вывод).
5. `node --test scripts/__tests__/*.spec.mjs` целиком, затем `git status --short`: только ваши файлы.
6. `wc -l docs/agent-cards/*.md` — все ≤ 70 (README ≤ 120).

## 6. Отчёт (по-русски, коротко)

1. Таблица: карточка → строк → источники (какие файлы кода сверены).
2. Исправленные порты (было → стало).
3. Gates: команда → результат с реальным выводом; `NOT RUN` с причиной.
4. Что оставлено DevOps (строка для `ci.yml`), что — Чингизу.
5. Явно: ничего не закоммичено, `module-maps` не менялись.
