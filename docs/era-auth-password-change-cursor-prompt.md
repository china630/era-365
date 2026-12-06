# ERA Auth. Смена пароля, принудительная смена, сброс админом, ротация bootstrap-пароля

Версия 1 (06.12.2026, Asia/Baku). Рабочая папка: `D:\My Projects\era-ecosystem`. Основные пакеты: `era-orchestrator` (канонический IdP: Nest API + Next web + platform-web), `packages/satellite-kit` (общий UI и auth-хелперы), `era-finance-core` (свой локальный логин, фаза 3).

**Зачем.** DevOps нашёл: все 9 пользователей ERA (включая супер-админа) и 1 аккаунт агентского портала используют короткий дефолтный bootstrap-пароль, который лежит в публичном репозитории. DevOps сбросит их скриптом на проде. Код сейчас **не умеет**: менять пароль залогиненному пользователю, принуждать к смене при первом входе и после сброса админом, обнулять чужие сессии, ограничивать частоту попыток. Этот промпт добавляет всё это и убирает дефолт из кода, сидов и документации.

**Про значение дефолтного пароля.** В этом файле, в коде, тестах, отчёте и логах значение **не пишем и не печатаем**. Везде называй его «the default bootstrap password». Любая команда, которая могла бы его вывести (grep по значению с выводом строк), в отчёт не попадает: в отчёте только `файл:строка`.

---

## 0. Правила

- **Не делай `git commit` / `push` / веток.** Коммит и деплой делает Чингиз.
- **Миграции только create-only.** Пиши `prisma/migrations/<ts>_<name>/migration.sql` руками или через `prisma migrate dev --create-only`. Не применяй (`migrate deploy`, `db push`, `reset` запрещены). Новые колонки nullable или с default. Старые не удаляй. Метка времени строго позже последней миграции (`20261202230000_site_content_v4`).
- **Без `.env` и секретов.** Не открывай, не печатай, не создавай `.env`. Имена ключей можно, значения нельзя. Новые `process.env.*` не добавляй, кроме случая, где это прямо сказано ниже.
- **16 GB RAM.** Не запускай `next dev` / `next build` / `nest start`, Docker, БД, браузер, Playwright. Тесты только точечно: `npx jest <путь> --runInBand` или `--maxWorkers=2`. `tsc` только `--noEmit -p <tsconfig>`. `prisma generate` можно (БД не нужна), по одной команде за раз.
- Не трогай PATH, Node, Docker, глобальные настройки.
- Код, комментарии и тесты на английском. Отчёт по-русски.
- **Без привязки к клиенту.** Никаких названий клиентов, доменов, e-mail конкретных людей в коде, тестах, текстах, миграциях. Тестовые данные только вида `user@example.test`.
- UI-строки: **az (основной)**, ru, en. Каждый новый ключ сразу в трёх `messages/*.json`. Хардкода текста нет. Азербайджанский с правильными буквами (ə, ı, ş, ç, ğ, ö, ü), термины: «Şifrə», «Cari şifrə», «Yeni şifrə», «Şifrəni dəyiş».
- Существующее остаётся рабочим. `POST /auth/login` для нормального пользователя отвечает как раньше (те же поля). Старые эндпоинты не ломаем, новые добавляем рядом.
- Не логируй пароли, хэши, токены, `temporaryPassword`. Ни в аудит, ни в `console`, ни в ответ ошибки.
- Номера строк ниже взяты из рабочей копии `dev` на 06.12.2026. Перед правкой сверяй, при сдвиге ищи по имени символа.

---

## 1. Факты из кода (проверено 06.12.2026)

### 1.1 Orchestrator: как устроен вход сейчас
- `era-orchestrator/packages/database/prisma/schema.prisma:2534-2555` модель `User`: `email`, `passwordHash`, `isSuperAdmin`, шифрованные имена. **Нет** `mustChangePassword`, `passwordChangedAt`, версии сессии.
- `era-orchestrator/apps/api/src/auth/auth.controller.ts:12-76` маршруты: `login`, `register-user`, `register-organization`, `token/refresh`, `sso/exchange`, `finance-handoff`, `satellite-sso-ticket`, `finance-handoff/redeem`. **Эндпоинта смены пароля нет.**
- `era-orchestrator/apps/api/src/auth/auth.service.ts`:
  - `login` 40-110: `bcrypt.compare`, сразу выдаёт access + refresh. Нет проверки флага.
  - `refresh` 216-280: проверяет подпись refresh и существование user, больше ничего. Пароль сменили, а refresh жив 7 дней (`issueRefreshToken` 585-603).
  - `switchOrganization` 282-306, `ssoExchange` 388-442, `redeemFinanceHandoffTicket` 649-700: тоже выдают токены без проверки флага/версии.
  - `buildClaims` 512-560, `issueAccessToken` 562-583 (по умолчанию 12h, `ERA_JWT_ACCESS_EXPIRES`), `verifyAccessToken` 496-510 (audience `era-finance-core`).
  - bcrypt cost 10 (`registerUser` 188). У bcrypt лимит 72 байта пароля.
- `era-orchestrator/apps/api/src/common/guards/jwt-auth.guard.ts:19-43`: только проверка подписи JWT, **без чтения БД**. Значит «разлогинить остальные сессии» без версии сессии невозможно.
- `era-orchestrator/apps/api/src/auth/jwt-payload.type.ts:3-14`: нет `sv`/`typ`.
- `era-orchestrator/apps/api/src/auth/dto/login.dto.ts:3-15` (пароль `MinLength(1)`), `dto/register-user.dto.ts:8` (`MinLength(8)`, других правил нет).
- Создание пользователей с временным паролем без принуждения к смене: `platform/workforce/workforce-self.service.ts:676-697` (`enableCabinet`, пароль вида `Era` + hex + `!`).
- Роли и гварды для админских ручек: `admin/org-access-credential.controller.ts:12-14` (`JwtAuthGuard, SuperAdminGuard, PermissionsGuard` + `@RequirePermissions(CP_PERMISSION.ADMIN_PLATFORM)`), `common/guards/super-admin.guard.ts:10-18`.
- Аудит: модель `AuditLog` (`schema.prisma:3095-3115`: `organizationId?`, `userId?`, `entityType`, `entityId`, `action`, `oldValues`, `newValues`, `clientIp`, `userAgent`). Образец записи: `admin/org-access-credential.service.ts:86-100`.

### 1.2 Агентский портал и кабинет покупателя
- `schema.prisma:3368-3379` `AgencyPortalAccount` (`email`, `passwordHash`, `active`), `schema.prisma:3402-3413` `BuyerPortalAccount` (то же). Флагов нет.
- `agency-portal/agency-portal.controller.ts:33-46` `login` подписывает JWT `{ sub, email, actor: "agency" }` (8h) модульным секретом (`agency-portal.module.ts:12-19`). `requireAgencyJwt` 87-104.
- `agency-portal/agency-portal.controller.ts:58-62` и `agency-portal.service.ts:236-252` `POST /agency-portal/set-password`: **публичный**, принимает `email + currentPassword + newPassword`, правил силы нет кроме `MinLength(8)` (`dto/agency-portal.dto.ts:46-57`), ничего не ограничивает по частоте, сессии не гасит. Это ещё и оракул проверки пароля без лимита.
- `agency-portal.service.ts:29-48` `login` без флага; `invite` 161-234 создаёт аккаунт с временным/заданным паролем без принуждения к смене (183-184). `dto.password?.trim()` допускает любой пароль от 8 символов (`dto/agency-portal.dto.ts:39-43`).
- Кабинет покупателя повторяет те же паттерны: `buyer-portal/buyer-portal.controller.ts:43,58,68,77`, `buyer-portal.service.ts:41,192,248-255`.
- UI агентского портала: `era-orchestrator/apps/web/app/agency/login/page.tsx` (273 строки): режим «сменить пароль» 135-209 дёргает публичный `set-password` с email+current+new; выбор отеля 211-239. Кабинет покупателя `apps/web/app/buyer/login/page.tsx` (133 строки), смены пароля в UI нет.

### 1.3 Главное приложение (web)
- Токены в `localStorage` (`apps/web/lib/orch-api.ts:4-5` `era_orch_access_token` / `era_orch_refresh_token`), refresh `orch-api.ts:120-126`, обёртка `orchFetch` 150+.
- `apps/web/lib/auth-context.tsx` (363 строки): `userFromToken` 56-67, `login` 164-181, `applyAccessToken` 183-190.
- `apps/web/app/login/page.tsx` 252 строки: `onSubmit` 91-169 ждёт `accessToken` (104-109) и сразу `login(...)`. Использует `AuthLoginCard` из `@era/satellite-kit/ui`.
- Настройки: `apps/web/app/settings/*` (subscription, team, access, orders, invoices), сайдбар `components/layout/orch-sidebar.tsx:105-117` и 505-545. Страницы смены пароля нет.
- Супер-админ: `apps/web/app/super-admin/security/page.tsx` (306 строк) и `apps/platform-web/app/(console)/security/page.tsx`.
- `middleware.ts:19-34` список `CABINET_PREFIXES` (нужен новый префикс для страницы смены пароля).
- Сообщения: `apps/web/messages/{az,ru,en}.json`, есть `auth`, `portalLogin` (`changePassword`, `changePasswordTitle`, `currentPassword`, `newPassword`, `confirmPassword`, `passwordMismatch`, `passwordChanged`, `backToLogin`).

### 1.4 Rate limiting: сейчас его по факту нет
- `era-orchestrator/apps/api/src/app.module.ts:6` импортирует `ThrottlerGuard`, `:52-54` настраивает `ThrottlerModule` (600/мин), но **`APP_GUARD` на `ThrottlerGuard` не зарегистрирован** (`:87-92` только `JwtAuthGuard`), и `grep ThrottlerGuard` находит только импорт. Значит все существующие `@Throttle(...)` (billing, kafe-onboard, connector-resolve и др.) **сейчас не работают**.
- `apps/api/src/main.ts:22-30`: нет `trust proxy`, перед API стоит Traefik, поэтому `req.ip` может быть адресом прокси, и все клиенты попадут в один счётчик.
- Паттерн Redis-клиента в API: `auth/handoff-ticket.store.ts:9-47` (`ioredis`, `REDIS_URL`).
- **Не включай ThrottlerGuard глобально в этой задаче** (изменит поведение всех эндпоинтов). Сделай отдельный лимитер для auth-эндпоинтов (§3.WP4), а в отчёте отметь находку про неработающие `@Throttle`.

### 1.5 Bootstrap и дефолтный пароль
Дефолтный bootstrap-пароль зашит литералом в нескольких местах и молча используется в проде:
- `era-orchestrator/packages/database/prisma/lib/platform/upsert-platform-super-admins.ts`: `:4` зашитый дефолтный e-mail супер-админа, `:6` литерал дефолтного пароля, `:26-31` `platformSuperAdminBootstrapPassword()` откатывается на дефолт **в любом окружении, в том числе production**, `:33-35` deprecated-константа вычисляется при загрузке модуля, `:45-66` `upsertPlatformSuperAdmins` (`reset_password` перезаписывает хэш при каждом вызове, `create` без флага смены).
- Закоммиченное зеркало: `era-orchestrator/packages/database/runtime-cjs/platform/upsert-platform-super-admins.js:12` (и :27-41). Его нужно пересобрать/поправить синхронно.
- `era-finance-core/packages/database/prisma/lib/platform/upsert-platform-super-admins.ts:6,26-35,44-65`: то же самое во второй БД.
- `era-finance-core/packages/database/prisma/scripts/ops/platform/prod-init.ts:118-121`: **`db:prod-init` вызывает `upsertPlatformSuperAdmins(prisma, "reset_password")`**. Каждый прогон prod-init после ротации вернул бы супер-админу bootstrap-пароль. Обязательно исправить (§3.WP7).
- `era-finance-core/packages/database/prisma/seeds/core/platform-super-admins.ts:11-13` (`reset_password` при `SEED_DEMO_ORG=1`).
- `packages/satellite-kit/src/auth/platform-super-admin.ts:3,26-39`: в production уже бросает ошибку без env, но в остальных окружениях возвращает литерал; также читает `ECOSYSTEM_DEMO_PASSWORD`.
- Запуск скриптов: `era-orchestrator/package.json:16` (`db:bootstrap-local` с `--reset-password`), `era-orchestrator/packages/database/prisma/scripts/bootstrap-platform-admins.ts:8-21`, `tools/bootstrap-local.mjs:262,333`, `tools/write-local-credentials.mjs:14,85`.

### 1.6 Где встречается дефолтный пароль (триаж, ~100 файлов по подстроке)
Поиск «подстрока в любых файлах» даёт ~130 строк в ~86 файлах, но **большинство ложные**: то же числовое значение встречается внутри примеров VÖEN (10 цифр), тестовых идентификаторов, CRC-фикстур, openapi-примеров, сгенерированного Prisma runtime, HTML-отчётов. Правило: **меняем только вхождения, где значение целиком является паролем** (отдельный токен в контексте пароля). Подстроки внутри других чисел и сгенерированные/отчётные файлы не трогаем.

Список настоящих вхождений (29 строк, `файл:строка`; перепроверь поиском токена как отдельного слова, значение в вывод не печатай):
- Код и сиды: `era-orchestrator/packages/database/prisma/lib/platform/upsert-platform-super-admins.ts:6`, `…/runtime-cjs/platform/upsert-platform-super-admins.js:12`, `era-finance-core/packages/database/prisma/lib/platform/upsert-platform-super-admins.ts:6`, `packages/satellite-kit/src/auth/platform-super-admin.ts:3`, `era-orchestrator/packages/database/prisma/scripts/seed-lab-demo-org.ts:18`, `packages/era-contracts/src/lab-demo.ts:10` (экспортируемая константа `ownerPassword`, найди потребителей), `era-finance-core/packages/database/prisma/seeds/demo/demo-organizations.ts:21,170` (`LAB_DEMO_OWNER_PASSWORD` и комментарий), `era-finance-core/apps/api/src/scripts/local-mock-seed.ts:260`, `era-finance-core/apps/api/_load_finance_users.cjs:8` (закоммиченный bcrypt-хэш этого пароля, удалить хэш), `era-clinic/prisma/load-*-staff.cjs:11 (staff loader script)`, `era-hotel-pms/prisma/load-*-staff.cjs:5 (staff loader script)` (имена файлов не переименовывай).
- Инструменты: `tools/bootstrap-local.mjs:262,333`, `tools/write-local-credentials.mjs:14,85`.
- Конфиги: `.env.example:77`, `.github/workflows/design-regression.yml:51,52,69,71`.
- Документация: `docs/SETUP_AND_RUN.md:365`, `docs/SMOKE_ALL_SERVICES.md:122` (и контекстные 635, 640), `era-fnb-pos/doc/UAT-SMOKE.md:311`, `era-orchestrator/doc/UAT-SMOKE-RBAC.md:10`, `e2e/design-regression/snapshots/README.md:12`.
- Проверь контекст и реши по месту (в имени строки есть «pass/login/demo», но может быть не пароль): `docs/adr/era-kafe-edition.md:23`, `docs/module-maps/orchestrator.md:13`, `docs/adr/satellite-organization-bind.md:35`, `docs/adr/satellite-seed-hygiene.md:17`, `era-bank-core/apps/api/__tests__/dbo-auth.spec.ts:14`, `era-bank-core/packages/database/prisma/seed.ts:405,408,433`, `era-crm/prisma/scripts/seed-demo-crm.ts:309`, `era-hotel-pms/prisma/seed.ts:370`, `era-hotel-pms/prisma/seed-fo-demo.ts:86,89`, `era-fnb-pos/prisma/seed-demo.ts:2`.
- Оставить как есть (не пароли): примеры VÖEN и ИНН (`create-org.dto.ts`, `register-org.dto.ts`, `create-employee.dto.ts`, `buyer/agency-portal-negative.spec.ts`, seed-ы с `voen:`), `crc_test.go`, `viber_message.json`, openapi-примеры, `*generated*`, `playwright-report`, `build/`.

---

## 2. Принятые решения (дизайн)

1. **Версия сессии.** В `User`, `AgencyPortalAccount`, `BuyerPortalAccount` добавляем: `mustChangePassword Boolean @default(false) @map("must_change_password")`, `passwordChangedAt DateTime? @map("password_changed_at") @db.Timestamptz(6)`, `sessionVersion Int @default(0) @map("session_version")`. Любая смена или сброс пароля увеличивает `sessionVersion` в той же транзакции, что и запись хэша. Токены несут claim `sv`. Токен без `sv` считается `sv = 0` (чтобы не выкинуть всех при выкладке).
2. **Ограниченный токен.** Если у пользователя `mustChangePassword = true`, вход не выдаёт обычную сессию. Ответ `200` с телом `{ mustChangePassword: true, passwordChangeToken, expiresInSec, user: { id, email } }`. Полей `accessToken`, `refreshToken`, `claims` **нет** (это важно: `era-finance-core/apps/api/src/control-plane/control-plane.client.ts:118-135` берёт `accessToken` из ответа). Токен: JWT с `typ: "pwd-change"`, **отдельным audience** (`era-orchestrator-pwd-change`), TTL 10 минут, без ролей, прав и организации, claim `sv`. Тем же ключом подписи (`accessTokenSignOptions`). Из-за другого audience его не примут ни `verifyAccessToken`, ни finance-core, ни другие сервисы.
3. **Что разрешено ограниченному токену.** Только `POST /auth/change-password`. В `JwtAuthGuard` вводим декоратор `@AllowPasswordChangeScope()`; ограниченный токен на любом другом хендлере даёт `403 { code: "PASSWORD_CHANGE_REQUIRED" }`.
4. **Нормальный токен тоже проверяется по БД.** `JwtAuthGuard` после проверки подписи читает `select { sessionVersion, mustChangePassword }` по PK. `claims.sv !== sessionVersion` → `401 { code: "SESSION_REVOKED" }`. Если флаг стоит, а токен обычный → `403 PASSWORD_CHANGE_REQUIRED` (кроме хендлера с `@AllowPasswordChangeScope()`). Один индексный запрос на запрос приемлем; допускается маленький in-process кэш до 5 секунд, который сбрасывается при смене пароля в этом же процессе. Выбери сам и опиши.
5. **Смена пароля.** `POST /auth/change-password` `{ currentPassword, newPassword }`, принимает и обычный токен, и ограниченный. Всегда требует `currentPassword` (в принудительном режиме это временный или дефолтный пароль). В одной транзакции: проверка текущего, политика, новый `bcrypt` (cost 12), `passwordChangedAt = now()`, `mustChangePassword = false`, `sessionVersion + 1`, аудит. Ответ: **новая полноценная сессия** (`accessToken`, `refreshToken`, `claims`, `user`, в том же формате, что и `login`) с новым `sv`. Остальные сессии пользователя после этого недействительны (и их refresh тоже).
6. **Сброс админом.** `POST /v1/admin/users/password-reset` `{ target: "user" | "agency" | "buyer", email, temporaryPassword? }`. Только супер-админ (гварды как `org-access-credential.controller.ts:12-14`). Сервер ставит `mustChangePassword = true`, `sessionVersion + 1`, пишет хэш. Если `temporaryPassword` не передан, генерирует случайный (24 символа, `crypto.randomBytes`, base64url, проходит политику). Передан: проходит политику. Ответ один раз `{ target, email, temporaryPassword, mustChangePassword: true }` с `Cache-Control: no-store`; пароль нигде не сохраняется и не логируется. Нельзя сбросить самого себя (для этого есть change-password). Неизвестный e-mail → `404`.
7. **Все пути выдачи токенов** обязаны уважать флаг и версию: `login`, `refresh`, `switchOrganization`, `ssoExchange`, `redeemFinanceHandoffTicket`, `createFinanceHandoffTicket`, `createSatelliteSsoTicket`, агентский и покупательский `login`/`pick`. Иначе принуждение обходится.
8. **Политика пароля** (одна функция, используется и на сервере, и в UI; сервер главный):
   - длина 12..128 символов и не более 72 байт UTF-8 (лимит bcrypt; иначе пароль молча обрезается);
   - не меньше 3 из 4 классов (строчные, прописные, цифры, прочие) **или** длина ≥ 16 (парольная фраза);
   - не из списка частых (встроенный список порядка 200 записей плюс слова продукта: `era`, `era365`, `password`, `parol`, `admin`, `welcome`, `qwerty`, `baku`, `azerbaijan`, `letmein`) и не из простых шаблонов: одинаковые символы, возрастающие/убывающие последовательности длиной ≥ 4 (цифры, буквы, ряды клавиатуры), повтор одного блока;
   - не содержит локальную часть e-mail и слова из имени (≥ 4 символов), без учёта регистра;
   - не совпадает с текущим паролем;
   - отдельный запрет на «the default bootstrap password» отдельно не нужен и значение в список не вносим: он отсекается общими правилами (длина, последовательность).
   Коды ошибок: `PASSWORD_TOO_SHORT`, `PASSWORD_TOO_LONG`, `PASSWORD_LOW_COMPLEXITY`, `PASSWORD_TOO_COMMON`, `PASSWORD_PATTERN`, `PASSWORD_CONTAINS_IDENTITY`, `PASSWORD_SAME_AS_CURRENT`, `INVALID_CURRENT_PASSWORD`. Ответ `400 { code, message, violations: string[] }` (при нескольких нарушениях перечисляем коды). Индикатор силы в UI (0-4) считается той же функцией и носит только подсказывающий характер.
9. **Где лежит политика.** `packages/satellite-kit/src/auth/password-policy.ts` (чистый TS без Node-API, чтобы работал и в браузере), экспорт через `packages/satellite-kit/package.json` (`exports`, образец `:53-56`, `./auth/password-policy`). API-образ Orchestrator уже копирует и собирает `satellite-kit` (`era-orchestrator/Dockerfile:20-27,79`). Обязательно пройди `.github/scripts/check-satellite-kit-exports.mjs`. Если импорт из API окажется несовместим с jest-маппингом (`apps/api/jest.config.js` `moduleNameMapper`), добавь аналогичный маппинг. Дублировать код не надо; если без дубля никак, сделай parity-тест и отметь в отчёте.
10. **Лимитер.** Свой сервис, Redis (`ioredis`, `REDIS_URL`, образец `handoff-ticket.store.ts`) с **in-memory fallback**, если Redis недоступен (логируй предупреждение, не открывай доступ без лимита). При превышении `429` с заголовком `Retry-After` и `{ code: "AUTH_RATE_LIMITED" }`. Ответ на неверный пароль и неизвестный e-mail одинаковый (нет перечисления).

---

## 3. Работы

### WP1. База данных (create-only)
1. `era-orchestrator/packages/database/prisma/schema.prisma`: добавить три поля (§2.1) в `User` (:2534-2555), `AgencyPortalAccount` (:3368-3379), `BuyerPortalAccount` (:3402-3413).
2. Миграция `era-orchestrator/packages/database/prisma/migrations/<ts>_auth_password_lifecycle/migration.sql`: `ALTER TABLE users | agency_portal_accounts | buyer_portal_accounts ADD COLUMN must_change_password boolean NOT NULL DEFAULT false, ADD COLUMN password_changed_at timestamptz NULL, ADD COLUMN session_version integer NOT NULL DEFAULT 0;`. Существующие строки флаг не получают (DevOps включает его отдельно).
3. Скрипт для DevOps, **не запускай**: `era-orchestrator/packages/database/prisma/scripts/force-password-change.ts`. Аргументы `--email <addr>` (повторяемый) или `--all-users`, `--agency`, `--buyer`; ставит `must_change_password = true` и `session_version = session_version + 1`; печатает только число затронутых строк. Образец структуры: `bootstrap-platform-admins.ts:8-26`.
4. Только после изменения схемы: один раз `npm run db:generate` в `era-orchestrator`, чтобы типы совпали. Закоммиченные клиенты в `packages/database/generated/` не правь руками, если они не отслеживаются git (проверь `git ls-files`); если отслеживаются, перегенерируй и отметь в отчёте.

### WP2. Политика пароля и общие хелперы
1. `packages/satellite-kit/src/auth/password-policy.ts`: `validatePassword(candidate, ctx: { email?, names?, currentMatches? }) → { ok, violations, score }`, `PASSWORD_MIN_LENGTH`, `PASSWORD_MAX_LENGTH`, `PASSWORD_MAX_BYTES`, `generateTemporaryPassword(bytes = 18)` (Node-only часть вынести в отдельный файл или импортировать `crypto` лениво, чтобы клиентский бандл не ломался; смотри приём в `packages/satellite-kit/src/auth/password.ts:1-14`).
2. Экспорт в `package.json` и `src/index.ts` (образец `:223`), прогон `check-satellite-kit-exports`.
3. `era-orchestrator/apps/api/src/auth/password-policy.pipe.ts` (или метод сервиса): превращает результат в `BadRequestException({ code, message, violations })`.
4. DTO: `dto/change-password.dto.ts` (`currentPassword` `@IsString @MinLength(1) @MaxLength(256)`, `newPassword` `@IsString @MaxLength(256)`, без `MinLength`, длину проверяет политика, чтобы коды были единообразными). `login.dto.ts` не менять. `AgencyPortalLoginDto.password` (`dto/agency-portal.dto.ts:7-9`, `MinLength(8)`) снизить до `MinLength(1)`, чтобы не блокировать вход старым коротким паролям. `AgencyPortalSetPasswordDto` и `AgencyPortalInviteDto.password` (`:39-43`, `:46-57`) перевести на политику.

### WP3. Orchestrator: токены, гвард, вход, смена, сброс
Файлы: `era-orchestrator/apps/api/src/auth/*`, `common/guards/jwt-auth.guard.ts`.
1. `jwt-payload.type.ts:3-14`: добавить `sv?: number`, `typ?: "access" | "pwd-change"`. `buildClaims` (`auth.service.ts:512-560`) принимает и кладёт `sv`.
2. `auth.service.ts`:
   - `issueRefreshToken` (585-603) кладёт `sv`; `refresh` (216-280) сравнивает `sv` с БД и проверяет `mustChangePassword` (иначе `401 SESSION_REVOKED` / `403 PASSWORD_CHANGE_REQUIRED`). Токен без `sv` = 0.
   - Новый `issuePasswordChangeToken(user)` и `verifyPasswordChangeToken(token)` (audience `era-orchestrator-pwd-change`, `typ: "pwd-change"`, TTL 10 минут, никаких ролей).
   - `login` (40-110): после успешного `bcrypt.compare` (47-50), если `user.mustChangePassword`, пишем аудит `LOGIN_PASSWORD_CHANGE_REQUIRED` и возвращаем ограниченный ответ (§2.2). Остальное без изменений.
   - Новый `changePassword({ userId, currentPassword, newPassword, ctx })` (§2.5), возвращает ту же форму, что `login` для нормального пользователя (для одиночного членства и без членств; для нескольких членств берём `isHome` или первое, как в `resolveLoginMembership` 365-372, и отдаём `memberships`, чтобы UI мог показать выбор компании).
   - `switchOrganization` (282-306), `ssoExchange` (388-442: проверка флага и `sv` для найденного по e-mail пользователя), `redeemFinanceHandoffTicket` (649-700), `createFinanceHandoffTicket` (619-647), `createSatelliteSsoTicket` (447-494): проверка флага/версии.
3. `auth.controller.ts`: `@Post("change-password")` с `@UseGuards(JwtAuthGuard)`, `@AllowPasswordChangeScope()`, лимитер (WP4), `clientIp` и `userAgent` передаются в аудит. Допустимо добавить `@Get("password-policy")` (публичный, отдаёт числа политики для UI), если UI его использует.
4. `common/guards/jwt-auth.guard.ts:19-43` и новый `common/decorators/allow-password-change-scope.decorator.ts`: логика §2.3-2.4. Для `@Public()` путь не меняется (24). Ошибки как в §2.3-2.4, формат `{ code, message }`.
5. Новый `admin/admin-user-password.controller.ts` и `admin/admin-user-password.service.ts`: §2.6, зарегистрировать в `AdminModule`. Использовать `AuditLog`: `entityType` `User` | `AgencyPortalAccount` | `BuyerPortalAccount`, `action` `PASSWORD_RESET_BY_ADMIN`, `userId` = актёр, `newValues` = `{ target, generated: boolean }` (без пароля).
6. Создание пользователей с временным паролем теперь ставит `mustChangePassword = true`: `platform/workforce/workforce-self.service.ts:687-697` (новый пользователь cabinet; существующего не трогать), агентский `invite` 183-193, покупательский `buyer-portal.service.ts:192-196`. `registerUser` (`auth.service.ts:180-214`, самостоятельная регистрация) флаг **не** ставит; но пароль проверяется политикой (`dto/register-user.dto.ts:8` дополнить, чтобы старое `MinLength(8)` не противоречило политике).

### WP4. Лимитер
1. `era-orchestrator/apps/api/src/auth/auth-rate-limiter.service.ts` + `AuthRateLimitGuard` (или перехватчик). Регистрировать только на auth-эндпоинтах, **не глобально**.
2. Таблица лимитов (константы в одном месте, покрыть тестами):

| Ручка | Ключ | Лимит |
|---|---|---|
| `POST /auth/login`, `/agency-portal/login`, `/buyer-portal/login`, legacy `set-password` | e-mail + IP | 8 неудач / 15 мин |
| то же | только e-mail (любой IP) | 20 неудач / 15 мин (мягкая блокировка на окно) |
| то же | только IP | 60 попыток / 15 мин |
| `POST /auth/change-password` (и агентская/покупательская) | userId/accountId | 5 неудач / 15 мин |
| то же | IP | 30 / 15 мин |
| `POST /v1/admin/users/password-reset` | актёр | 20 / час |

   Успешный вход сбрасывает счётчик «e-mail + IP», но не счётчик «только e-mail». Попытка при блокировке пишет аудит `AUTH_LOGIN_THROTTLED` (не чаще одной записи на ключ за окно).
3. Определение IP: сначала прочитай настройки Traefik в `docker-compose.yml:87-113` и `traefik/` (только читать), определи число доверенных хопов. Если он один, включи в `main.ts` (рядом с `:22-23`) `trust proxy` на этом числе и бери `req.ip`; иначе используй самый правый адрес `X-Forwarded-For` по образцу `satellite-events/connector-resolve.controller.ts:22-43`. Опиши выбор в отчёте. Нового env не добавляй.

### WP5. Агентский портал и кабинет покупателя (API)
Файлы: `era-orchestrator/apps/api/src/agency-portal/*`, `buyer-portal/*`.
1. `login` (`agency-portal.service.ts:29-48`, контроллер `:33-46`): если `mustChangePassword`, вернуть ограниченный ответ (`mustChangePassword: true`, `passwordChangeToken`, без `accessToken` и без списка отелей). Ограниченный агентский токен: `actor: "agency"`, `typ: "pwd-change"`, TTL 10 минут.
2. Обычный агентский JWT получает `sv`; `requireAgencyJwt` (`agency-portal.controller.ts:87-104`) сверяет `sv` и флаг по БД.
3. Новый `POST /agency-portal/change-password` (Bearer агентский токен, обычный или ограниченный): `{ currentPassword, newPassword }`, политика, `sessionVersion + 1`, ответ с новым агентским `accessToken` и списком отелей. Аудит в `AuditLog` (`userId: null`, `entityType: "AgencyPortalAccount"`, `entityId` = id аккаунта, `action`: `PASSWORD_CHANGED` | `PASSWORD_CHANGE_FAILED` | `LOGIN_PASSWORD_CHANGE_REQUIRED`).
4. Публичный `POST /agency-portal/set-password` (`:58-62`) оставить **как совместимый алиас на один релиз**: тот же код под капотом, лимиты как у входа (общий счётчик), политика, `sessionVersion + 1`, ответ `{ ok: true }`. Пометить `@deprecated` и отметить в отчёте как кандидат на удаление.
5. То же для покупателя (`buyer-portal.controller.ts:43,58,68`, `buyer-portal.service.ts:41,248-255`): `login` с ограниченным ответом, `POST /buyer-portal/change-password`, `set-password` как алиас, `sv`.
6. Ограничение, которое надо честно записать в ADR и отчёт: после смены пароля агентская SSO-сессия, уже запущенная внутри отеля (`launchUrl`, `agency-portal.service.ts:129-157`), этим механизмом не обнуляется; её срок определяет модуль отеля.

### WP6. UI (apps/web, apps/platform-web, satellite-kit/ui)
Общий компонент: `packages/satellite-kit/src/ui/password-change-card.tsx` + экспорт в `ui/index.ts` (рядом с `AuthLoginCard`, `:42-49`). Принимает `labels`, `mode: "forced" | "voluntary"`, `requireCurrent`, `onSubmit`, `busy`, `error`, `policyHints`; поля текущий/новый/повтор, показать/скрыть, индикатор силы, подсказки по правилам, `autoComplete` (`current-password`, `new-password`), доступность (aria-live для ошибок). Стили из существующих токенов (`AUTH_FIELD_*`, `FORM_INPUT_CLASS`, `MODAL_FOOTER_PRIMARY_CLASS`, как в `agency/login/page.tsx:6-17`). Новые цвета и иконки не придумывать.

**Главное приложение**
1. `apps/web/app/login/page.tsx:91-169`: перед чтением `accessToken` проверить `mustChangePassword`; тогда токен смены кладём **в `sessionStorage`** (не в `localStorage`, `setOrchTokens` не вызываем) и делаем `router.replace("/change-password")`.
2. Новая страница `apps/web/app/change-password/page.tsx`: режим forced; если токена смены нет, редирект на `/login`. После успеха `login(accessToken, user, refreshToken)` из `lib/auth-context.tsx:164-181`, очистка `sessionStorage`, затем та же маршрутизация по числу компаний, что и в `login/page.tsx:130-165` (вынести общую функцию, чтобы не копировать). Добавить `/change-password` в `middleware.ts:19-34` (`CABINET_PREFIXES`).
3. Новая страница `apps/web/app/settings/security/page.tsx` (режим voluntary, нужен вход, `useRequireAuth`): после успеха заменить токены (`applyAccessToken`, `auth-context.tsx:183-190`), показать «остальные сессии завершены». Пункт в сайдбаре `components/layout/orch-sidebar.tsx` рядом с 505-545.
4. Если API ответил `403 PASSWORD_CHANGE_REQUIRED` или `401 SESSION_REVOKED` на обычный запрос, `orchFetch` (`lib/orch-api.ts:150+`) должен: для `SESSION_REVOKED` очистить токены и отправить на `/login?reason=revoked` (новый ключ сообщения), для `PASSWORD_CHANGE_REQUIRED` отправить на `/login`.
5. Админ-сброс: на `apps/web/app/super-admin/security/page.tsx` (306 строк) и `apps/platform-web/app/(console)/security/page.tsx` добавить карточку «Сброс пароля»: тип (пользователь / агентский / покупатель), e-mail, необязательный временный пароль, кнопка, подтверждение. Результат показывается один раз с кнопкой «копировать» и предупреждением «пароль больше не будет показан». Не писать пароль в URL, `console`, localStorage.

**Агентский портал** (`apps/web/app/agency/login/page.tsx`)
6. `onLogin` (46-73): если `mustChangePassword`, показать экран принудительной смены (`PasswordChangeCard` forced) в рамках `AuthPublicShell`; успех приводит к тому же выбору отеля (211-239) с новым токеном.
7. Режим смены на публичной форме (135-209) заменить: смена идёт **только после входа** из экрана выбора отеля (кнопка «Şifrəni dəyiş», Bearer токен, `POST /agency-portal/change-password`). Кнопку «сменить пароль» на форме входа (`extraLinks` 258-270) убрать. Публичный `set-password` UI больше не вызывает.
8. Кабинет покупателя `apps/web/app/buyer/login/page.tsx`: экран принудительной смены (тот же компонент) и кнопка смены после входа. Минимально, только чтобы принудительный режим не запер пользователя.

### WP7. Bootstrap и дефолтный пароль
1. **Единый резолвер.** В `packages/satellite-kit/src/auth/platform-super-admin.ts:26-39` и в обеих копиях `upsert-platform-super-admins.ts` (orchestrator `:26-35`, finance-core `:26-35`) убрать литерал и откат на него.
   - Если `PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD` (или `ECOSYSTEM_DEMO_PASSWORD`, только в satellite-kit) задан, то значение **обязано пройти политику** из WP2 (минимум 12 символов, не слабое). Иначе исключение с текстом «<KEY_NAME> is too short or too weak (min 12 characters)», **значение в сообщении не печатать**.
   - Если не задан: в production исключение; вне production тоже исключение с подсказкой «set <KEY_NAME> or run tools/bootstrap-local.mjs» (дефолта нет нигде).
   - Удалить deprecated-константы `PLATFORM_SUPER_ADMIN_DEFAULT_PASSWORD` (orchestrator `:33-35`, finance-core `:33-35`), которые вычисляются при импорте. Проверить потребителей (`seeds/demo/demo-organizations.ts:14` берёт только `PLATFORM_SUPER_ADMIN_EMAILS`).
2. `upsertPlatformSuperAdmins` (orchestrator `:45-66`, finance-core `:44-65`): при `create` ставить `mustChangePassword: true`; при `update` режим `preserve_password` **не трогает** ни хэш, ни флаг, ни `sessionVersion`; режим `reset_password` пишет хэш из env, ставит `mustChangePassword: true`, `sessionVersion + 1`. Зашитый дефолтный e-mail (`:4`) в production не использовать: как в `packages/satellite-kit/src/auth/platform-super-admin.ts:9-11`, в production при отсутствии `PLATFORM_SUPER_ADMIN_EMAILS` список пуст.
3. Поправить закоммиченное зеркало `era-orchestrator/packages/database/runtime-cjs/platform/upsert-platform-super-admins.js` (если оно собирается скриптом, пересобери скриптом; если нет, правь синхронно руками) и убедись, что нет расхождения.
4. **`era-finance-core/packages/database/prisma/scripts/ops/platform/prod-init.ts:118-121`**: заменить `"reset_password"` на `"preserve_password"`. Добавить комментарий: prod-init не должен сбрасывать пароли. Аналогично `seeds/core/platform-super-admins.ts:11-13`: `reset_password` только при `SEED_DEMO_ORG=1` **и** `NODE_ENV !== "production"`. В `bootstrap-platform-admins.ts` (оба пакета) `--reset-password` в production отклонять, если не передан явный флаг `--allow-production-reset`.
5. `tools/bootstrap-local.mjs:262,333` и `tools/write-local-credentials.mjs:14,85`: без литерала. Для локальной разработки скрипт один раз генерирует случайный пароль (20+ символов), передаёт его дочерним процессам через env и записывает в `tmp/era-local-credentials.md` (каталог в списке «никогда не коммитить», см. `scripts/era-ship-prepush.mjs:42-51`). Текст в `write-local-credentials.mjs:85` не раскрывает значение.
6. Сиды и демо: перечень §1.6. Везде вместо литерала использовать резолвер (env) либо `crypto.randomBytes`-пароль, записанный в `tmp/`; пользователи, созданные сидами, получают `mustChangePassword: true`, **кроме** технических демо-учёток, помеченных явно, если это ломает автотесты (тогда пароль берётся из env и в репозитории его нет). `_load_finance_users.cjs:8`: удалить закоммиченный хэш (значение берётся из env или файл удаляется, если мёртвый; проверь использование).
7. Дизайн-регрессия: `.github/workflows/design-regression.yml:47-71`. Пароль для CI генерируется на шаге job (`openssl rand -base64 24`), маскируется (`::add-mask::`), экспортируется в `$GITHUB_ENV` и используется для `ECOSYSTEM_DEMO_PASSWORD`, `PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD`, `PLAYWRIGHT_PASSWORD`, `PLAYWRIGHT_CLINIC_PASSWORD`. Литералов в workflow нет. Проверь `e2e/design-regression/auth/helpers.ts` и другие чтения этих env: никаких литеральных fallback.
8. `.env.example:77`: оставить ключ с пустым значением и комментарием «min 12 characters, no default». Не вписывай реальных значений. Проверь, что `.env.production.example` и соседние `*.example` не содержат живых значений (DevOps отдельно готовит PR на заглушки, поэтому здесь только ключи `PLATFORM_SUPER_ADMIN_*`, остальное не трогай).
9. Документация: заменить литерал на `<value of PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD>` или ссылку на `tmp/era-local-credentials.md` в файлах из §1.6 (раздел «Документация» и спорные после проверки). `docs/DEPLOY_DIGITALOCEAN.ru.md:145,206` дополнить: «минимум 12 символов; при первом входе потребуется смена; `db:prod-init` пароли не сбрасывает».
10. Охранный тест, чтобы дефолт не вернулся: Jest-тест в `packages/satellite-kit` (и в orchestrator) проверяет, что резолвер бросает ошибку без env и при слабом значении, **и** что в файлах резолвера нет константы с литералом пароля (проверка по структуре: нет `DEFAULT_PASSWORD`, нет строковых литералов длиной ≤ 16 в присваивании пароля). Значение пароля в тесте не появляется.

### WP8. Finance-core (локальные пользователи, делать после WP1-WP7)
1. `era-finance-core/apps/api/src/control-plane/control-plane.client.ts:118-135`: `loginWithPassword` возвращает дискриминированный результат (`ok` / `mustChangePassword` / `invalid`). В `auth.service.ts:889-896` ответ `mustChangePassword` превращать в `403 { code: "PASSWORD_CHANGE_REQUIRED", message }` (с подсказкой сменить пароль через вход в ERA 365), а не в «Invalid credentials».
2. Своя схема `User` (`era-finance-core/packages/database/prisma/schema.prisma:1863+`): добавить те же три поля отдельной create-only миграцией (проверь каталог миграций finance-core и именование).
3. Локальный вход (`auth.service.ts:876-922`): при `mustChangePassword` выдавать ограниченный ответ как в §2.2 (отдельный audience, TTL 10 минут); `refreshFromCookie` (924-994) и `validateUserForJwtPayload` (1690-1734, вызывается `strategies/jwt.strategy.ts:33`) проверяют `sv` и флаг. Токены `signTokenPair` / `signTokenPairWithoutOrg` получают `sv`.
4. `updateMe` с `passwordChange` (1161-1264, `dto/update-me.dto.ts:17,59`): применить политику (WP2), cost 12, `sessionVersion + 1`, сброс флага, аудит; новая сессия в ответе или явное требование перелогина. Регистрация: `registerUser` 272-300 и `register` 302-360 проверяют политику.
5. UI: `era-finance-core/apps/web/app/settings/profile/page.tsx:45,137-171` показывает ошибки политики по кодам и индикатор силы (компонент из WP6) и сообщение, что другие сессии завершены.
6. Если после WP1-WP7 останется мало места, остановись после п.1-2 и перечисли оставшееся в отчёте.

### WP9. i18n (apps/web и finance-core web, az/ru/en одновременно)
Новый namespace `passwordChange` в `apps/web/messages/{az,ru,en}.json`: `title`, `forcedTitle`, `forcedSubtitle`, `adminResetNotice`, `currentPassword`, `newPassword`, `confirmPassword`, `show`, `hide`, `submit`, `submitBusy`, `success`, `successOthersSignedOut`, `mismatch`, `strength.0` … `strength.4`, `hints.minLength`, `hints.classes`, `hints.notCommon`, `hints.notIdentity`, `hints.notSame`, `errors.<CODE>` для всех кодов §2.8 и `AUTH_RATE_LIMITED`, `SESSION_REVOKED`, `PASSWORD_CHANGE_REQUIRED`, `rateLimited` (с подстановкой минут). Плюс `auth.sessionRevoked` для `/login?reason=revoked`, `settings.security.title` и пункт сайдбара, `portalLogin.changePasswordButton` / `portalLogin.passwordChangedSignIn`, `superAdmin.security.passwordReset.*` (заголовок, тип, e-mail, временный пароль, сгенерировать, «показывается один раз», копировать, скопировано, подтверждение, результат, нельзя сбросить себя). В platform-web: проверь, свои у него `messages` или общие, добавь туда же. Те же три языка в finance-web для WP8.5 (`apps/web` finance-core, использует свою систему переводов; следуй ей и не заводи вторую). Проверка паритета ключей: тот же набор ключей в трёх файлах (скриптом из головы или `node -e`), результат в отчёт.

### WP10. Аудит-события (сводка)
`AuditLog`, поля `clientIp` и `userAgent` заполнять всегда, пароли и хэши никогда:
`PASSWORD_CHANGED` (self), `PASSWORD_CHANGE_FAILED` (неверный текущий, не чаще лимита), `PASSWORD_POLICY_REJECTED` (без самого пароля, только коды), `LOGIN_PASSWORD_CHANGE_REQUIRED`, `PASSWORD_RESET_BY_ADMIN` (актёр, цель, generated), `SESSIONS_REVOKED` (причина: `password_change` | `admin_reset`), `AUTH_LOGIN_THROTTLED`, `BOOTSTRAP_ADMIN_CREATED` (если скрипт имеет доступ к `AuditLog`; иначе пропусти и отметь). Для сущностей без `User` актёра (агентский, покупательский аккаунт) `userId: null`, `entityType` по имени модели.

### WP11. ADR и документация
`docs/adr/era-auth-password-lifecycle.md`: решения §2, ограничения (токены downstream-сервисов живут до своего истечения, `ERA_JWT_ACCESS_EXPIRES` по умолчанию 12h; сессии внутри отелей после агентского SSO; satellite-локальные пользователи вне охвата), список неработающих `@Throttle` (1.4) и план их включения отдельной задачей. Обновить `docs/DEPLOY_DIGITALOCEAN.ru.md` (см. WP7.9).

---

## 4. Вне охвата (только перечисли в отчёте)
- Локальные пользователи сателлитов (clinic, hotel, F&B и др. на `scrypt`): у них свой логин. В clinic уже есть смена локального пароля (`era-clinic/src/lib/change-local-password.ts`, `era-clinic/__tests__/change-local-password.spec.ts`), в остальных нужно проверить. Дай список сателлитов, где смена пароля или принуждение отсутствуют, как кандидатов на следующий этап. Сами сателлиты не правь.
- Включение `ThrottlerGuard` глобально, history паролей (запрет повтора последних N), 2FA, сброс пароля по e-mail (self-service forgot password).
- Ротация секретов `.env`, подпись обновлений коннектора, права в GitHub: этим занимается DevOps.

---

## 5. Тесты (писать вместе с кодом; на PC запускать только Jest точечно)

**Orchestrator API (Jest, `era-orchestrator/apps/api/src/**/*.spec.ts`)**
- `auth/password-policy.spec.ts` (или рядом с пакетом): таблица случаев по каждому коду §2.8 (в том числе 72 байта в многобайтных символах, e-mail/имя внутри пароля, последовательности, повторы, парольная фраза ≥ 16 символов без классов, равенство текущему).
- `auth/auth-password-change.spec.ts`: неверный текущий пароль (код, аудит, счётчик лимитера); успех (новый хэш, `passwordChangedAt`, `mustChangePassword = false`, `sessionVersion + 1`, новая сессия несёт новый `sv`, **старый access и старый refresh отклоняются** гвардом и `refresh`); отказ политики; одинаковый пароль.
- `auth/auth-forced-change.spec.ts`: `login` с флагом возвращает `passwordChangeToken` и **не** возвращает `accessToken` / `refreshToken` / `claims`; гвард пропускает ограниченный токен только на `change-password` (на остальных `403 PASSWORD_CHANGE_REQUIRED`); `verifyAccessToken` отклоняет ограниченный токен (audience); `refresh`, `switchOrganization`, `ssoExchange`, `redeemFinanceHandoffTicket`, `createSatelliteSsoTicket` отклоняют при флаге; истёкший ограниченный токен; нормальный токен после сброса флага работает. Обнови существующий `auth/cp-auth-negative.spec.ts`, если мок гварда больше не подходит (в нём `verifyAccessToken` мокается без доступа к БД).
- `admin/admin-user-password.spec.ts`: не-супер-админ получает 403; успех для `user`, `agency`, `buyer`; ставит флаг и поднимает `sessionVersion`; сгенерированный пароль проходит политику; ответ с `Cache-Control: no-store`; аудит без пароля; сброс самого себя запрещён; 404 для неизвестного e-mail; лимит.
- `auth/auth-rate-limiter.spec.ts`: пороги и окна из таблицы WP4, `Retry-After`, мягкая блокировка по e-mail с разных IP, отсутствие перечисления (одинаковый ответ), fallback на память при недоступном Redis.
- `agency-portal/agency-portal-password.spec.ts` и `buyer-portal/buyer-portal-password.spec.ts`: ограниченный вход, `change-password`, алиас `set-password` (политика, лимит, `sv`), агентский JWT со старым `sv` отклоняется. Обновить существующие `agency-portal-negative.spec.ts`, `buyer-portal-negative.spec.ts`, если ломаются.
- `workforce/workforce-self` : `enableCabinet` для нового пользователя ставит `mustChangePassword`, для существующего не меняет.
- Тест на `force-password-change.ts` как чистую функцию (без БД), если выносишь ядро.

**Bootstrap и общий пакет**
- `packages/satellite-kit/src/auth/platform-super-admin.test.ts` и `password-policy.test.ts`: нет env → ошибка (production и не production); слабое/короткое значение → ошибка без печати значения; нормальное значение принято; нет константы-литерала.
- `era-orchestrator/packages/database/prisma/lib/platform/*.spec.ts` (если есть jest в пакете; иначе тест в API рядом с использованием): `create` ставит `mustChangePassword`; `preserve_password` не трогает хэш и флаг; `reset_password` ставит флаг и `sessionVersion + 1`; production без `PLATFORM_SUPER_ADMIN_EMAILS` даёт пустой список.
- Finance-core (WP8): `auth` spec на `loginWithPassword` с `mustChangePassword`, `updateMe` политика и `sv`, `prod-init` использует `preserve_password` (структурный тест или проверка вызова).

**UI**
- Jest для web нет. Если в `e2e/mocked/` есть образец для orchestrator-web, добавь mocked-спеки (route-mock без реального бэкенда) для: принудительная смена после входа, ошибка политики, смена из настроек, агентский поток. **Браузер на PC не запускай**, спеки только пиши и перечисли в отчёте как «не запускались».
- `tsc --noEmit -p apps/web/tsconfig.json` и `apps/platform-web` после правок (по одному).

---

## 6. Gates (в конце, по одной команде за раз, не больше 2 воркеров)

1. `npm run db:generate` в `era-orchestrator` (и в `era-finance-core`, если трогал схему).
2. `npx jest <изменённые спеки> --runInBand` в `era-orchestrator/apps/api` (по группам, не весь набор сразу), затем `npm run test:api` в `era-orchestrator` (это шаг prepush `scripts/era-ship-prepush.mjs:309-313`; если слишком тяжело для PC, прогон `--maxWorkers=2`, и отметь время).
3. `npx jest` для `packages/satellite-kit` (изменённые тесты) и `node .github/scripts/check-satellite-kit-exports.mjs`.
4. Finance-core: целевые спеки `npx jest <путь> --runInBand` в `era-finance-core/apps/api`; `npm run validate:no-nas-literals` (шаг prepush `:300`).
5. `npx tsc --noEmit -p` для `era-orchestrator/apps/api`, `apps/web`, `apps/platform-web`, `packages/satellite-kit` (и finance-core api/web, если трогал).
6. Корень репозитория: `npm run lint:cursor-rules`, `npm run lint:design-tokens`, `npm run lint:baku-clock`, `npm run check:acceptance`.
7. **`npm run ship:prepush`** (корень). Если на PC не проходит из-за ресурсов, запусти `node scripts/era-ship-prepush.mjs --quality-only` и честно напиши, что не удалось.
8. Самопроверка на утечку: поиск дефолтного bootstrap-пароля как отдельного токена в изменённых и новых файлах (`git status`/`git diff --name-only`) должен дать 0 вхождений. **В отчёт только `файл:строка`, значение не печатать.** Отдельно покажи, что подстрочные совпадения (VÖEN-примеры и т.п.) оставлены намеренно.

---

## 7. Что вернуть (отчёт по-русски)

1. Сводка по WP1-WP11: что сделано, что нет и почему.
2. Список файлов (новые и изменённые) с `файл:строка` ключевых мест.
3. Выбранные решения: кэш гварда или нет; как определяется IP и сколько хопов у Traefik; где лежит политика; пересобрано ли зеркало `runtime-cjs`.
4. Вывод всех gates (сжато, итоговые строки PASS/FAIL, число тестов) и что **не** запускалось (браузерные спеки, полный prepush) и почему.
5. Находки: неработающие `@Throttle` (1.4); публичный `set-password` как оракул; `prod-init` с `reset_password`; зашитый дефолтный e-mail супер-админа; список спорных вхождений §1.6 и как каждое решено.
6. Для DevOps (что им передать): имена колонок и миграции, скрипт `force-password-change.ts` и его аргументы; что скрипт сброса паролей должен ставить `must_change_password = true` и увеличивать `session_version`, иначе старые токены (до 12 часов) и refresh (7 дней) останутся валидными; последовательность выкладки (миграция, затем код, затем сброс).
7. Остаточные риски и вне охвата (§4).

**Не делай `git commit`.**
