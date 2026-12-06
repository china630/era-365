# ERA F&B. Этап 1: полный веб, API-контракт под будущее приложение, оплата картой и фискализация

Рабочая папка: `D:\My Projects\era-ecosystem\era-fnb-pos` (Next 15 + Nest 11 + Prisma 6, `messages/{az,ru,en}.json`).
Общие пакеты: `packages/era-fiscal`, `packages/satellite-kit`, `packages/era-contracts`.
Новое Go-приложение моста: `apps/era-fnb-bridge` (рядом с `apps/era-lab-connector`).
ТЗ: `docs/era-fnb-pos-uiux-spec.md` v1.6. Ниже это **[ТЗ §N]**, gap-таблица там же в §7 (G1–G30).
Анализ Elektraweb: `docs/elektraweb-pos-uiux-analysis.md`.

Решение Чингиза (02.12.2026):
1. Сначала полностью доводим **веб-версию F&B**: все функции и API.
2. Потом на её основе делаем Windows-приложение F&B тем же стеком, что ERA Lab Connector. Стек: Go + Wails v3 + тот же React, portable exe, трей, офлайн-очередь, вход orgNo + login + пароль, конфиг устройств на сервере по тенанту, обновление по кнопке оператора.
3. F&B работает на терминале. **В обеих версиях (веб и app) должна быть оплата банковской картой** через POS-терминал банка.

Этот промпт только про этап 1. Приложение Wails здесь **не делаем**. Но всё, что делаем, должно подходить для него без переделок: контракт API, слой драйверов на Go, офлайн-модель.

---

## 0. Правила

- **Не делай `git commit` / `push` / веток.** Ship + push делает Чингиз.
- **Миграции только create-only.** Пиши SQL-миграцию в `prisma/migrations/<ts>_<name>/migration.sql`, руками или через `prisma migrate dev --create-only`. Не применяй её, не делай `db push`/`migrate deploy`/`reset`. Обратная совместимость: новые поля nullable или с default. Старые поля не удаляй.
- **Без `.env`.** Новые настройки не кладём в переменные окружения. Настройки организации и точки хранятся в БД (§F1), а секреты устройств в каталоге устройств платформы (уже есть `FiscalDeviceRef.secrets`, гидратация через Sync). Новых `process.env.*` не добавлять.
- **16 GB RAM.** Не запускай `next dev`/`next build`/`nest`, Docker, БД и браузер. Тяжёлые команды запускай по одной.
  - Jest только точечно: `npx jest <путь> --runInBand`.
  - `tsc` только `--noEmit -p tsconfig.json` (и `tsconfig.nest.json`). Если нужно, задай `NODE_OPTIONS=--max-old-space-size=4096`.
  - Go: `gofmt`, `go vet`, `go test ./... -count=1` внутри `apps/era-fnb-bridge`.
- Не трогай PATH, Node, Docker и глобальные настройки. Не ставь глобальные пакеты.
- Код, комментарии и тесты пиши на английском. Отчёт мне пиши по-русски.
- UI-строки: **az (основной)**, ru, en. Каждый новый ключ сразу во всех трёх файлах `messages/*.json`, термины по глоссарию [ТЗ §9]. Хардкода текста в компонентах нет.
- Визуальный стиль ERA (`@era/satellite-kit/ui`, токены, [ТЗ §15]). Раскладку и сценарии Elektraweb можно копировать, цвета, иконки и бренд нельзя [ТЗ R4].
- **Не выдумывай протоколы банков и касс.**
  - Где нет документации (ECR конкретного банка, API NBA или CasPos), делай интерфейс, mock и простой драйвер «по описанию».
  - В коде ставь `TODO(verify: <что проверить>)`, в отчёте собери всё в список.
  - Если код расходится с этим промптом, верь коду и отметь это в отчёте.
- **Никогда не подделывай одобрение карты.** Сейчас `PartialFiscalDriver.bankAuthorize` в `packages/era-fiscal/src/drivers/partial.ts` возвращает синтетический `authRef`. В live-режиме это запрещено (§F6.7).
- Номер карты (PAN), CVV, трек-данные и PIN не храним и не логируем нигде. Только маска `**** 1234`, бренд, RRN, код авторизации, TID/MID.
- Существующее остаётся рабочим: hall mode, буфет, лимиты, ikram, room charge, defer-to-hub, меню дня, cedvel, PIN-табель, доставка, бронь, QR-меню, импорт, X/Z, журнал. Старые эндпоинты не ломаем, новые добавляем рядом.

---

## 1. Факты из кода (проверено 02.12.2026, на них опираемся)

- **Модели** (`prisma/schema.prisma`): `Outlet`, `PosHall`, `PosTable` (code, seats, zone, status, `currentTicketId`), `Ticket`, `TicketLine`, `PosShift`, `PosCashDrop`, `MenuCategory`, `MenuItem`, `MenuItemPrice`, `MenuItemSoldOut`, `FnbLimitHolder`, `TableReservation`, `DeliveryInboxOrder`, `FnbOrgProfile` (`integrationSettingsJson`), `StaffRoster`, `PinClockEvent`, `Role`, `User`, `SatelliteAuditLog`, буфет (10 моделей), cedvel (4 модели).
- **Ticket** хранит **один** способ оплаты: `paymentMethod`, `tenderRoute` (CASH|CARD|TRANSFER|ROOM|LIMIT|IKRAM), `cardTerminalLabel`, `hubFiscalReceiptId`. Своих полей для RRN, кода авторизации и фискального ID нет.
- **TicketLine**: qty, цена, `kitchenStatus` (NEW/FIRED/IN_PREP/DONE/VOID), `courseNumber`, `scheduledFireAt`, `notes`. Нет seat, модификаторов, lineOp, станции.
- **Нет вообще** (поиск по коду = 0): модификаторы и порции, `TicketPayment`, `Printer`/`PrintJob`, `seatNo`, `lineOp`, сервисный сбор и чаевые, геометрия столов (`posX`), объединение чеков (merge), SSE/WebSocket.
- **Оплата**: `POST /api/tickets/:id/pay` (`nest/native/controllers/tickets__id_pay.ts`), тело `{method, amount?, cashTendered?, fiscalDeviceId?, bankTerminalId?, limitHolderId?}`. Для фискальных методов вызывает `saleForSatelliteRouted` (`@era/satellite-kit`), затем `closeTicketOnPay`.
  - Фискализация и «авторизация банка» выполняются **на сервере** (Node).
  - Сервер в облаке, а e-kassa и банковский терминал стоят в LAN ресторана. Из облака их не достать. **Это главный архитектурный разрыв**, его закрывает мост (§F7).
- **`packages/era-fiscal`**:
  - Интерфейс `FiscalDriver`: `sale`, `refund`, `voidReceipt`, `openShift`, `xReport`, `zReport`, `bankAuthorize`, `bankCapture`, `bankReverse`, `status`, `lastReceipt`.
  - Драйверы: `mock`, `omnitech` (HTTP-агент, без агента выдаёт stub-чек), `nbc-http`/`nbc-stub`, `cybernet-http`/`cybernet-stub`, `partial`.
  - Каталог устройств `FiscalDeviceRef` (kind `FISCAL_KKM` | `BANK_POS`, providerId, endpoint, externalIds TID/MID/KIZ, secrets). In-memory, гидратация из Sync (`satellite-kit/src/integration/fiscal-device-hydrate.ts`).
  - Idempotency-store in-memory.
  - Флаги через env: `ERA_FISCAL_LIVE`, `ERA_FISCAL_*_URL/TOKEN`, `KKM_DRIVER`. По правилам их нужно перевести на настройки (§F1).
- **Смена**: `PosShift.fiscalDeviceId`, `PosShift.bankTerminalId` (привязка ККМ и POS к смене), `GET /api/fiscal/devices?kind=FISCAL_KKM|BANK_POS`.
- **KDS**: `src/lib/kds.service.ts` берёт `ticketLine.findMany` по статусам без фильтра точки, `take: 100`. `KdsPanel.tsx` = 102 строки. Станций нет.
  - `TODO(verify)`: тенантная изоляция идёт через `runWithFnbTenant`/расширение Prisma? Проверь. Если нет, это баг: добавь фильтр org и outlet.
- **Офлайн**: `src/lib/offline-queue.ts` (IndexedDB, только `pay` и `fire`), `POST /api/offline/replay`, `Ticket.externalRef` уникален по org.
- **Вход**: `POST /api/auth/login` → cookie (`authCookieName()`, 8 ч), `/api/auth/me`, `/api/auth/session/refresh-permissions`, PIN-терминал (`auth_pin`, `auth_terminal`, `Outlet.terminalRevokedAt`).
- **Склад и рецептуры** живут в Finance: `MenuItem` содержит finance SKU, recipe SKU и revenue code (импорт `31-Product-Cards.xlsx`), списание идёт через `stock-consumption.ts` (env `STOCK_CONSUMPTION_ENABLED`). В F&B рецептов как моделей нет, и это правильно. Нужны только предупреждения (G30).
- **Отель**: `pms-bridge-client.ts`, `in-house`, `pms_guest-entitlements`, `tickets__id_room-charge`, `tickets__id_defer-to-hub`, `tickets_room-service`, webhooks брони.
- **Готовые API, у которых нет UI**: `fire-course`, `scheduledFireAt`, `tickets__id_split`, `tickets__id_move`, `tickets__id_discount`, `waiterLabel`.

Если при чтении кода найдёшь расхождение с этим разделом, отметь его в отчёте (раздел «Расхождения»).

---

## 2. Решения по архитектуре (обязательные)

### 2.1 Один контракт API для веба и будущего app
- Каждый экран работает как **клиентское SPA** поверх REST `/api/*`. Данных, которые доступны только из серверного компонента Next, быть не должно.
- Все вызовы из UI идут через один типизированный клиент `src/lib/api/` (`fnbApi.tickets.addLine(...)` и т.п.). В компонентах прямого `fetch` нет.
- Схемы запросов и ответов лежат в zod: `packages/era-contracts/src/fnb/*`. Из них сгенерируй или напиши `doc/openapi/fnb-pos-api-v1.yaml`.
- Авторизация: сервер принимает и текущую cookie, и **`Authorization: Bearer <тот же токен>`**, чтобы будущий app на Go мог работать без браузера. `TODO(verify)`: умеет ли это уже `satellite-kit`. Если нет, добавь чтение Bearer в `fnbNestSession`, cookie не трогай.
- Каждая мутирующая операция принимает `clientOpId` (UUID v7, генерирует клиент). Повтор с тем же `clientOpId` возвращает тот же результат: **200 и `duplicate: true`**, как в LIS v1. На этом строятся офлайн-очередь веба (F10) и outbox будущего app.

### 2.2 Оплата картой: четыре режима, один интерфейс
Факты по Азербайджану (источники в конце, §8):
- Общепит обязан принимать оплату через e-kassa (онлайн-ККМ), которая в реальном времени подключена к системе ДВС. Фискальный ID выдаёт NMQ кассы, а не наш POS.
- Для налоговой льготы 2026 по безналу карточный терминал должен быть **интегрирован с ККМ «в единой операционной системе»**, а **RRN** транзакции должен попасть в фискальный чек и в ДВС.
- На практике в AZ встречаются такие варианты:
  - банк «внутри» e-kassa (smart-kassa банка или оператора: Kapital, PASHA, Unibank, ABB, CasPos на SUNMI, NBA с «bank port»);
  - отдельный терминал (PAX A35 и т.п.), который интегрирован с e-kassa оператора (Omnitech);
  - автономный терминал, при котором RRN вводится в кассу вручную (NBA требует RRN, если «bank yoxdur»).

Отсюда режимы (`PaymentTerminal.mode`, настраивается по устройству в каталоге):

| Режим | Как проходит карта | Где RRN | Когда |
|---|---|---|---|
| `FISCAL_INTEGRATED` | Команду продажи с картой получает e-kassa. Она сама гоняет свой банк и печатает фискальный чек с RRN | Ответ драйвера e-kassa | smart-kassa или e-kassa с банком внутри (NBA bank port, Omnitech + PAX). Предпочтительный режим |
| `ECR_DIRECT` | Мост сам говорит с терминалом банка по ECR (TCP/COM/USB). Получает RRN и передаёт его в фискальную продажу | Ответ терминала | Если банк дал ECR-протокол, а e-kassa принимает внешний RRN |
| `SMARTPOS` | Терминал на Android, где оплата и фискал в одном устройстве. Для нас это тот же `FISCAL_INTEGRATED` по LAN API устройства | Ответ устройства | Kapital, PASHA, CasPos и т.д. |
| `MANUAL` | Кассир проводит карту на автономном терминале и вводит RRN (и, по желанию, последние 4 цифры) в POS | Ввод кассира | Фолбэк всегда. Офлайн, сбой моста, нет интеграции |

**Где исполняется:** e-kassa и терминал стоят в LAN, поэтому команды исполняет **ERA F&B Bridge** (Go, §F7) на ПК кассы. Сервер только оркестрирует (`PaymentIntent`, `FiscalJob`) и хранит результат. В будущем app тот же Go-код будет встроен в exe.

### 2.3 Как браузер достаёт до моста
1. **Relay через сервер (основной путь).** Мост держит исходящий WebSocket к ERA (`/api/edge/v1/stream`). Браузер на любом устройстве (планшет официанта, телефон, касса) создаёт `PaymentIntent`, сервер отдаёт команду мосту, мост исполняет и шлёт результат. Браузеру не нужен localhost, поэтому работает и с планшетов.
2. **Прямой localhost (быстрый путь, только на том же ПК).** `http://127.0.0.1:<port>` и `ws://127.0.0.1:<port>/v1/ws`.
   - Chrome 142+ показывает запрос разрешения Local Network Access («доступ к другим приложениям на этом устройстве»). Страница должна быть на https.
   - UI ловит отказ и подсказывает, как дать разрешение. Пока разрешения нет, работает relay.
3. **Нет интернета (только веб).** Relay недоступен. Если касса на том же ПК, что мост, работаем по localhost. Иначе остаётся `MANUAL`, а фискал уходит в «fiskal gözləyir» и в очередь моста. Полный офлайн будет в app (этап 2).

**Безопасность моста:**
- Слушает только `127.0.0.1`.
- Проверяет `Origin` по allowlist из конфига точки.
- Паринг с сервером: одноразовый код из админки F&B → токен `fnbb_…`, хранится через DPAPI. Как `lisc_` у Lab Connector: подпись HMAC тела, ts в мс.
- **Каждая денежная команда (sale, refund, reverse) подписана сервером** и несёт `intentId + amount + terminalId + exp ≤ 120 с`. Мост исполняет только подписанные команды, поэтому чужая страница не может запустить возврат.

---

## 3. Блоки работ

Делай по порядку. После каждого блока прогоняй его gate (§5). Если блок упирается в данные, которых нет (протокол банка, API кассы), делай интерфейс + mock + `TODO(verify)` и иди дальше.

### F0. Инвентаризация и контракт (до любого UI)
1. Составь `doc/API-INVENTORY.md`: каждый контроллер из `nest/native/controllers/*` с методом, путём, правом, телом, ответом и пометкой, кто из UI его вызывает. Отдельно отметь мёртвые (UI нет) и дубли.
2. Опиши zod-схемы в `packages/era-contracts/src/fnb/` для всех эндпоинтов, которые использует POS-поток: auth, outlets, halls/tables, menu, tickets/lines, payments, shifts, reports, kds, print, edge, fiscal. Напиши `doc/openapi/fnb-pos-api-v1.yaml`.
3. Сделай клиент `src/lib/api/` и переведи на него существующие панели: `FloorPanel`, `OrdersPanel`, `PosShiftPanel`, `KdsPanel`, `MenuAdminPanel`, `TablesAdminPanel`, `SalesJournalPanel`. Поведение не меняй.
4. Добавь `clientOpId` + идемпотентность в мутирующие ticket-эндпоинты. Хранение: таблица `FnbClientOp` (orgId, clientOpId unique, endpoint, responseJson, createdAt) с TTL-очисткой.
5. Bearer-авторизация (§2.1).

### F1. Настройки без `.env`
1. Модель `FnbSetting` (organizationId, outletId?, key, valueJson, updatedAt, updatedBy). Уникальность (org, outlet, key). Это аналог `system_config` в era-clinic, только по тенанту и точке.
2. Сервис `getFnbSetting(key, {org, outlet})`: сначала точка, потом организация, потом default из кода.
3. Перенеси на него бизнес-флаги: `ERA_FISCAL_LIVE` → `fiscal.live`, `KKM_DRIVER`/`ERA_FISCAL_PROVIDER` → `fiscal.defaultProvider`, `STOCK_CONSUMPTION_ENABLED` → `stock.consumptionEnabled`, `FB_POS_PMS_STUB` → `pms.stub`, `FB_NOTIFY_RECIPIENT` → `notify.recipient`.
   - На переходный период env читается как fallback с warning в логе. Удаление env — отдельная задача, в отчёте дай список.
   - Инфраструктурные секреты (`AUTH_JWT_SECRET`, сервисные токены, URL orchestrator) **не трогай**.
4. URL и токены драйверов (`ERA_FISCAL_OMNITECH_URL/TOKEN` и т.п.) переводятся в `FiscalDeviceRef.endpoint/secrets` из каталога устройств. Env остаётся только fallback.
5. UI: `admin/settings` получает секции «Ödəniş və kassa», «Servis haqqı», «Çap», «Oflayn». Права: менеджер или админ точки.

### F2. Модель данных (одна create-only миграция `2026120xxxxxxx_fnb_stage1`)
По [ТЗ §11] плюс оплата и фискал:
- **Модификаторы:** `ModifierGroup`, `Modifier`, `MenuItemModifierGroup`, `TicketLineModifier`, `MenuItemPortion` (или порция как обязательная группа, выбери одно и обоснуй).
- `MenuItem.station` (default `MAIN`), `isFavorite`, `favoriteRank`.
- `TicketLine`: `seatNo`, `lineOp` (NONE/VOID/IKRAM/ZAY), `lineOpReasonId`, `lineOpBy`, `lineOpAt`, `priceOverrideBy`, `movedFromTicketId`, `clientOpId`.
- `Ticket`: `serviceAzn`, `servicePct`, `tipAzn`, `discountAzn`, `discountReasonId`, `crmCustomerId?`, `offlineNo`, `deviceId`, `mergedIntoTicketId`, `fiscalStatus` (NONE/PENDING/DONE/FAILED/NOT_REQUIRED), `fiscalReceiptId`, `fiscalQr`.
- `PosTable`: `posX`, `posY`, `width`, `height`, `shape`, `rotation`.
- `Outlet`: `serviceChargePct`, `requireCovers`, `afterFireGoTo`, `showDishPhotos`, `autoLockSec`.
- `LineOpReason` (code, kind, label az/ru/en, requiresManager).
- **`TicketPayment`**: id, ticketId, method, amount, currency, fxRate, amountAzn, tipAzn, status (PENDING/APPROVED/DECLINED/CANCELLED/UNKNOWN/REVERSED/REFUNDED), `paymentIntentId?`, `rrn?`, `authCode?`, `cardMask?`, `cardBrand?`, `terminalTid?`, `merchantMid?`, `entryMode` (INTEGRATED/MANUAL), `roomReservationId?`, `limitHolderId?`, `signatureUrl?`, `createdBy`, `clientOpId`, `createdAt`. `Ticket.paymentMethod`/`tenderRoute` продолжаем заполнять (основной метод) для совместимости и отчётов.
- **`PaymentIntent`**: id, org, outletId, ticketId, terminalDeviceId, mode, amountAzn, tipAzn, kind (SALE/REFUND/REVERSAL), status (CREATED/SENT/IN_PROGRESS/APPROVED/DECLINED/CANCELLED/UNKNOWN/EXPIRED), route (RELAY/LOCAL/MANUAL), `bridgeId?`, `requestJson`, `resultJson`, `rrn?`, `authCode?`, `createdBy`, `expiresAt`, timestamps.
- **`FiscalJob`**: id, org, outletId, ticketId?, shiftId?, kind (SALE/REFUND/VOID/OPEN_SHIFT/X/Z/DEPOSIT/WITHDRAW), fiscalDeviceId, status (QUEUED/SENT/DONE/FAILED/NEEDS_ATTENTION), attempts, lastError, requestJson, resultJson, `fiscalId?`, `qrPayload?`, `bridgeId?`.
- **`EdgeBridge`**: id, org, outletId, name, tokenHash, status (PENDING/ACTIVE/REVOKED), version, lastSeenAt, capabilitiesJson, `pairCode?`, `pairCodeExpiresAt?`.
- **Печать:** `Printer` (outletId, name, kind NETWORK_ESCPOS/BRIDGE_USB/BROWSER, address, stations[], paperWidth 58/80, bridgeId?), `PrintJob` (type, payload, printerId, status QUEUED/PRINTED/FAILED, attempts, clientOpId).
- `ShiftCardSettlement` (shiftId, terminalDeviceId, ourTotalAzn, terminalTotalAzn, count, varianceAzn, reportText, at).

### F3. Зал и экран заказа (G1, G3, G4, G5, G6, G10, G13, G21; [ТЗ §5.2, §5.3, §5.5])
- «Zal» становится домашним экраном. Плитка стола показывает статус, сумму, ⏱ и официанта. Фильтры Bütün/Mənim/Açıq. Есть редактор схемы (drag, форма, поворот) в `admin/tables`.
- «Sifariş» в три колонки, счёт справа (28–30%), фиксированный подвал быстрой оплаты (G9).
- Ряд «Qonaq» (`seatNo`). Операции со столом: köçür (есть API), **birləşdir** (`POST /api/tickets/:id/merge`), **məhsulu köçür** (`POST /api/tickets/:id/lines/move`), смена официанта ⇄.
- Операции строки `POST /api/tickets/:id/lines/:lineId/op` {op: VOID|IKRAM|ZAY, reasonId, managerPin?}. PIN менеджера вводится поверх экрана, без выхода. Всё пишется в аудит (D14).
- UI для готовых API: курсы, «Marş», «Gözlət/İndi» (`fire-course`, `scheduledFireAt`).
- «★ Sürətli» и переключатель фото.
- Тач-требования [ТЗ §10] обязательны: кнопки ≥ 56 px, «Geri al» 5 с, long-press ≥ 450 мс.

### F4. Модификаторы и порции (G2; [ТЗ §5.4])
- Админка групп и модификаторов (min/max/required, цена-дельта), привязка к блюдам, импорт из Excel рядом с текущим.
- Карточка блюда в заказе. Модификаторы видны в счёте, в KDS, в кухонном тикете и в фискальной строке (имя + дельта; `TODO(verify)`: как e-kassa принимает модификаторы, отдельной строкой или в названии).
- В строке TicketLine сохраняется снапшот цен и имён.

### F5. Оплата и закрытие ([ТЗ §5.6]; G7, G8, G11, G12, G18)
- Новый поток вместо одного `pay`:
  - `POST /api/tickets/:id/payments` (наличные, перевод, лимит, ikram, room, валюта);
  - `DELETE /api/tickets/:id/payments/:pid` (только PENDING и только до закрытия);
  - `POST /api/tickets/:id/close` {print: bool}.
  - Старый `POST /api/tickets/:id/pay` оставить как обёртку «одна оплата + close», чтобы не сломать hall mode.
- Режимы раздела: Tam / Bərabər N / Qonaqlara görə / Məhsula görə / Məbləğ. «Ödənişi saxla» и «Böl və ödə» (есть `split`).
- Сервисный сбор: авто % из точки, можно снять с причиной. Чаевые: кнопки 5/10/15% или сумма, отдельная строка. Скидка суммой или % с причиной и PIN.
- Валюта по курсу из Finance (`TODO(verify)`: эндпоинт курса). Сдача всегда в AZN.
- `close` проверяет, что сумма APPROVED-оплат ≥ итога. Дальше создаёт `FiscalJob SALE` со всеми tender-ами (cash/card с RRN/…) и, если касса онлайн, ждёт фискальный ID до 15 с. Если не дождался, чек CLOSED с `fiscalStatus=PENDING`, стол освобождается, в шапке появляется «Fiskal gözləyir (N)».
- **Room charge не фискализируется в POS** ([doc/04] §4.3, `fiscalStatus=NOT_REQUIRED`). **Ikram и лимит** тоже без фискала, `TODO(verify у бухгалтера)`.
- «Bağlı çeklər»: повторная печать, смена способа оплаты (только у некарточных, с PIN менеджера, с фискальным возвратом и новой продажей), возврат (§F6.6).
- Finance-события (`dispatchFbSaleCompleted`, stock consumption) отправляются по тем же правилам, что сейчас, но с разбивкой по tender-ам.

### F6. Слой оплаты картой (сервер)
1. `POST /api/tickets/:id/payment-intents` {terminalDeviceId?, amountAzn, tipAzn?, clientOpId} → `{intent, route, bridgeOnline}`. Терминал по умолчанию берётся из смены (`PosShift.bankTerminalId`), потом из точки.
2. Сервер подписывает команду (§2.3) и отдаёт её мосту через relay. Если браузер на том же ПК, он может передать подписанную команду мосту сам по localhost.
3. `POST /api/edge/v1/intents/:id/result` (только мост, HMAC) с телом `{status, rrn, authCode, cardMask, cardBrand, tid, mid, stan?, receiptText?, rawDigest}`. При APPROVED создаётся `TicketPayment` (INTEGRATED). Повтор результата отдаёт `duplicate: true`.
4. **UNKNOWN** (таймаут или обрыв): повторную продажу автоматически **не делаем**. Мост выполняет `lastTransaction`/`status inquiry`, если драйвер умеет. Если не умеет, UI показывает «Nəticə məlum deyil. Terminalda yoxlayın» и даёт два варианта:
   - «Təsdiqlənib: RRN daxil et» → MANUAL-оплата со ссылкой на intent;
   - «Keçmədi» → CANCELLED.
   Оба только с PIN менеджера и в аудит.
5. **MANUAL**: `POST /api/tickets/:id/payments` {method: CARD, entryMode: MANUAL, rrn, authCode?, last4?, terminalDeviceId?}.
   - Валидация RRN: 12 символов [0-9A-Z] (ISO 8583 поле 37). Длина в настройке `card.rrnPattern`, `TODO(verify)` по банку.
   - RRN уникален по (org, terminal, день). Дубль ведёт к предупреждению и PIN.
6. **Отмена и возврат** по карте:
   - до закрытия банковского дня терминала: `REVERSAL` (void);
   - после: `REFUND` с привязкой к исходному RRN.
   Какой путь выбирать, решают `capabilities` драйвера и статус сверки смены. Фискальный возврат (`FiscalJob REFUND`, ссылка на исходный fiscalId) обязателен. В FISCAL_INTEGRATED это одна команда драйвера.
7. **Запрет подделки**: в `packages/era-fiscal` синтетический `bankAuthorize` из `partial.ts` и `mock.ts` разрешён только при `fiscal.live=false` и `outlet.demo=true`. В live он кидает `FiscalError(NOT_IMPLEMENTED)`. Серверная ветка `saleForSatellite` больше не «авторизует банк» сама. Для карты она требует `TicketPayment` со статусом APPROVED и RRN (integrated или manual). Тесты на это обязательны.
8. Права: `TICKETS_PAY` нужно на оплату, новое `CARD_REFUND` на возврат, `PAYMENT_OVERRIDE` на UNKNOWN и manual-подтверждение. Добавь их в `permissions.ts` и в системные роли (`ensure-system-fnb-roles.ts`).

### F7. ERA F&B Bridge (Go, `apps/era-fnb-bridge`)
Тот же стек и практики, что у Lab Connector 0.3: Go 1.26, `golang.org/x/sys` (DPAPI), `modernc.org/sqlite`, `yaml.v3`, без CGO, GUI subsystem без консоли, трей, одиночный экземпляр, автозапуск HKCU\…\Run (галочка), portable (`portable.flag` + `data/`).
- Wails-окно не нужно. Хватит трея с пунктами «Status», «Cihazlar», «Loqlar», «Yenilə», «Çıxış». Если без окна паринг неудобен, сделай маленькое Wails-окно в стиле ERA, но только для паринга и статуса.
- Код раскладывай так, чтобы app этапа 2 импортировал его без копирования. Публичные пакеты в `apps/era-fnb-bridge/pkg/…`, не в `internal/`. Модуль `era/fnb-bridge`. Lab Connector **не трогаем** (общая библиотека — отдельная команда Чингиза, [ТЗ §17]).
- Пакеты:
  - `pkg/edgeapi`: клиент ERA. Паринг `POST /api/edge/v1/pair {code}` → токен. Вызовы `config`, `heartbeat`, `stream` (WS), `intents/:id/result`, `fiscal-jobs/:id/result`. HMAC тела, ts в мс.
  - `pkg/payterm`: интерфейс
    ```go
    type Terminal interface {
      Capabilities() Caps // Sale, Refund, Reversal, LastTx, Settlement, Tip, Status
      Sale(ctx, SaleReq) (TxResult, error)
      Reversal(ctx, RevReq) (TxResult, error)
      Refund(ctx, RefundReq) (TxResult, error)
      LastTransaction(ctx) (TxResult, error)
      Settlement(ctx) (SettlementResult, error) // bank "gün sonu"
      Status(ctx) (DeviceStatus, error)
    }
    ```
    Драйверы:
    - `mock` (с задержкой, decline, timeout и unknown для тестов UI);
    - `manual` (ничего не шлёт, требует RRN);
    - `fiscalbridge` (делегирует оплату драйверу e-kassa в режиме FISCAL_INTEGRATED);
    - `ecr/generic-tcp` (каркас: framing STX/ETX/LRC, транспорт TCP/COM). Конкретные ECR-протоколы банков **только после документации**, `TODO(verify)`.
  - `pkg/fiscal`: Go-порт контракта `packages/era-fiscal` (те же поля `SaleInput`/`SaleResult`/`RefundInput`, tender-ы с RRN, VAT по строкам).
    - Драйверы: `mock`; `omnitech` (LAN API v2, по описанию порт 8989, логин оператора; сверить с текущим `omnitech.ts`, эндпоинты только из кода или документации, иначе `TODO(verify)`); `nba` (по описанию: fiscal port 9898, bank port 9999; `TODO(verify)` API); `caspos` (`TODO(verify)`).
    - Требование к каждому драйверу: продажа с картой передаёт RRN, а ответ содержит fiscalId (16 символов) и QR.
  - `pkg/print`: ESC/POS по TCP 9100 (58/80 мм, кириллица и азербайджанская латиница: ə, ğ, ı, ö, ş, ü, ç; `TODO(verify)` кодовой страницы конкретного принтера) и USB через Windows spooler.
  - `pkg/localapi`: HTTP + WS на `127.0.0.1:<port>` (default 47120, настраивается).
    - Эндпоинты: `GET /v1/health` (версия, paired, устройства, `outletId`), `POST /v1/commands` (только подписанные сервером), `WS /v1/ws` (статусы терминала: «Kartı yaxınlaşdırın», «PIN gözlənilir», …).
    - CORS и Origin строго по allowlist. Заголовок `Access-Control-Allow-Private-Network: true` на preflight.
  - `pkg/outbox`: sqlite. Результаты intent-ов и фискальных заданий копятся при обрыве и уходят по порядку с тем же ключом.
- Конфиг устройств (терминалы, e-kassa, принтеры, IP, порты, режимы) — **на сервере по тенанту и точке**, редактирует админ организации. Локально хранится только кэш (как решили для Lab, t111u). Секреты устройств приходят мостом через `config` и хранятся через DPAPI.
- Обновление: тот же механизм, что `docs/era-lab-connector-autoupdate-cursor-prompt.md` (баннер и кнопка оператора, проверка подписи и SHA256, откат). Для моста дополнительно: обновление недоступно, пока есть intent в IN_PROGRESS или фискальное задание в SENT.
- Версия **0.1.0**. Сборка `build.ps1`, проверка exe: GUI subsystem (как `cmd/verify-exe` у Lab).

### F8. Серверная часть моста и фискализации
- `nest/native/controllers/edge_*`: `pair`, `config`, `heartbeat`, `stream` (WS или SSE + long-poll, выбери одно и обоснуй; в Nest уже есть express), `intents/:id/result`, `fiscal-jobs/:id/result`.
- Админка `admin/devices`:
  - список мостов (статус, версия, last seen), кнопка «Qoşulma kodu», отзыв;
  - устройства точки: e-kassa, банковские терминалы и принтеры с режимом, IP, портом и привязкой к мосту;
  - кнопка «Yoxla» (status через мост).
  Каталог `FiscalDeviceRef` остаётся источником истины для фискальных и банковских устройств. Если каталог платформенный (Sync из orchestrator), в F&B держим только привязку устройство → мост и `mode`. `TODO(verify)`: где создаются устройства сейчас, найди и опиши.
- Очередь `FiscalJob`:
  - повтор с backoff;
  - `NEEDS_ATTENTION` после N неудач, с причиной из драйвера;
  - экран «Fiskal növbəsi» у менеджера: повторить, отметить «вручную пробито на кассе» с номером фискального чека, PIN.
- Индикатор в шапке POS: ●Kassa ✓ / ⚠ (N gözləyir) и ●Terminal ✓ / ✗.

### F9. Кухня и печать (G19, G20; [ТЗ §5.8])
- Станции (`MenuItem.station`), KDS-карточки с таймерами и SLA-цветами, курсы, «Hazır» → уведомление официанту (экран «Garson»). Исправь тенантную фильтрацию KDS (см. §1).
- Маршрутизация печати по станциям: кухонный тикет, marş-тикет, пречек, чек, X/Z. Очередь `PrintJob` с повтором, статус «Çap olundu / Çap olunmadı», ручной повтор.
- Печатает мост (сетевой или USB). Если моста нет, печать идёт через браузер (`window.print` с шаблоном 80 мм).

### F10. Офлайн веба и live-обновления (G23, G24; [ТЗ §8])
- PWA: Service Worker кэширует оболочку и ассеты.
- IndexedDB-кэш справочников: меню, модификаторы, цены, стоп-лист, столы, причины, способы оплаты, параметры точки. Версия справочника и дельты.
- Журнал операций расширяется на open, addLine, lineOp, move, merge, payments (CASH и MANUAL CARD), close, print. Replay идёт через `clientOpId` (F0).
- Офлайн-номер чека `T<device>-NNNN`.
- Правила [ТЗ §8 п.6–9]: Z офлайн в вебе запрещён, X с пометкой. Карта офлайн только MANUAL (или localhost-мост на той же машине). Фискал офлайн: «fiskal gözləyir» и очередь.
- Индикатор ●Online / ●Offline (N) / ●Sinxron…, касание открывает список операций.
- SSE `GET /api/stream/outlet/:id`: столы, стоп-лист, KDS, версии справочников, статусы intent-ов и фискальных заданий. Вместо перезагрузки страницы.

### F11. Смена, X/Z и сверка карт
- Открытие смены: выбор e-kassa и терминала (уже есть), `FiscalJob OPEN_SHIFT` (если драйвер требует).
- X: наш отчёт + `FiscalJob X`.
- Z:
  1. Блок при открытых чеках (есть), при `fiscalStatus=PENDING` и при intent-ах IN_PROGRESS/UNKNOWN (override менеджера с причиной).
  2. **Сверка банка**: `Settlement` терминала через мост → `ShiftCardSettlement`, расхождение крупно.
  3. `FiscalJob Z`.
  4. Отчёт с разбивкой по tender-ам, картам, чаевым, сервису, ikram, zay и void.
- Если терминал без сверки через ECR, кассир вводит итог банковского «gün sonu» вручную.
- Ночной аудит отеля по-прежнему блокируется открытой сменой ([doc/04] §4.2).

### F12. Остальное из ТЗ для «полного веба» (P1)
- G14 CRM-гость (поиск по телефону в `era-crm`; если API нет, интерфейс + `TODO(verify)`).
- G15 подпись гостя (canvas) в room charge и лимите.
- G30 предупреждения «нет recipe SKU / revenue code» у блюда (данные уже в MenuItem).
- G29 вход в POS = отметка `labor_clock`.
- Мобильный POS официанта [ТЗ §5.10]: те же экраны, адаптив.
- Доставка и навынос [ТЗ §5.11] на новом потоке оплаты.
- G16, G17, G22 (P2) **не делаем**, только оставляем места в модели.

### F13. i18n и глоссарий
- Все новые строки в az/ru/en, термины по [ТЗ §9]. Проверочный скрипт: ключи совпадают во всех трёх файлах, нет пустых.
- Тексты статусов карты и кассы на az, короткие и понятные кассиру: «Kartı terminala yaxınlaşdırın», «Ödəniş təsdiqləndi», «Rədd edildi: <səbəb>», «Nəticə məlum deyil», «Fiskal çek gözləyir», «Kassa ilə əlaqə yoxdur».

---

## 4. Чего не делать
- Не делать Wails-приложение F&B (это этап 2). Не трогать `apps/era-lab-connector`.
- Не регистрировать наш POS как «proqram kassası» и не формировать фискальный ID сами: его выдаёт только e-kassa из госреестра.
- Не хранить PAN, CVV и PIN. Не логировать токены `fnbb_…`, Bearer, секреты устройств.
- Не делать автоповтор карточной продажи после UNKNOWN.
- Не придумывать эндпоинты Omnitech, NBA, CasPos и ECR-протоколы банков. Только из кода, документации или `TODO(verify)`.
- Не удалять старые поля и эндпоинты. Не применять миграции. Не коммитить.

---

## 5. Gates
После каждого блока и в конце:
- `npx prisma validate` (era-fnb-pos). Миграция есть в `prisma/migrations`, не применена.
- `npx tsc --noEmit -p tsconfig.json` и `-p tsconfig.nest.json` (era-fnb-pos), `tsc --noEmit` в `packages/era-contracts` и `packages/era-fiscal`.
- Jest точечно, `--runInBand`:
  - идемпотентность `clientOpId`;
  - расчёт итогов (сервис, чаевые, скидка, модификаторы, split);
  - `close` с mixed tenders;
  - карта: approve, decline, unknown → manual с PIN;
  - запрет синтетического `bankAuthorize` в live;
  - RRN-валидация и дубль;
  - FiscalJob: retry → NEEDS_ATTENTION;
  - room charge без фискала;
  - Z-блокировки;
  - merge и lines/move;
  - lineOp с причиной;
  - i18n-скрипт.
- Существующие тесты `__tests__` и `packages/era-fiscal/src/__tests__` проходят.
- Мост: `gofmt -l .` пусто, `go vet ./...`, `go test ./... -count=1`.
  - Тесты: подпись команд (чужая и просроченная отклоняются), Origin allowlist, outbox (дубль, рестарт, порядок), mock-терминал (approve/decline/timeout → LastTransaction), фискальный mock (RRN попадает в чек), ESC/POS-рендер 80 мм (golden-файл с ə ğ ı ö ş ü ç).
- Сборка моста `.\build.ps1` → `bin\era-fnb-bridge.exe`, GUI subsystem, версия 0.1.0. Exe **не запускать**.

---

## 6. UAT (создай `era-fnb-pos/doc/UAT-FNB-STAGE1.md`, коротко, по-русски)
1. Зал: схема, фильтры, плитки с суммой и временем. Открыть стол, указать гостей.
2. Заказ: блюдо с модификаторами и порцией, номер гостя, курс 2, «Marş». На KDS станции и таймеры.
3. Ləğv, İkram, Zay строки с причиной и PIN менеджера. Отчёт «Qeyri-adi əməliyyatlar».
4. Объединить два стола, перенести 2 позиции на другой стол.
5. Оплата: 2 гостя поровну, один наличными (сдача), второй картой (mock-терминал) → фискальный чек (mock) с RRN, фискальный ID и QR в журнале.
6. Карта decline → понятная ошибка, стол не закрыт. Карта unknown → «Nəticə məlum deyil» → RRN вручную с PIN.
7. MANUAL-карта: сеть моста выключена → оплата с RRN → чек закрыт, «Fiskal gözləyir» → мост вернулся → ушло, без дублей.
8. Сервис 10% авто, чаевые 10%, скидка суммой с причиной. Всё видно в X.
9. Room charge: без фискала, в PMS ушёл. Ikram, лимит.
10. Возврат картой в тот же день (reversal) и на следующий (refund) на mock. Фискальный возврат.
11. Z: блок при открытом чеке и при «fiskal gözləyir». Сверка банка (mock), расхождение видно.
12. Офлайн веба 30 минут: заказы, кухня (печать через мост), наличные и manual-карта. Онлайн → синхрон без дублей.
13. Мост: паринг кодом из админки, статус в «Cihazlar», «Yoxla». Подмена Origin или неподписанная команда → отказ (в логе моста).
14. Языки az/ru/en на всех новых экранах.

---

## 7. Результат (что вернуть)
- По-русски по блокам F0–F13: что сделано (файлы), что `TODO(verify)` (общий список), что отложено.
- «Расхождения» с §1.
- Список env, которые переведены на `FnbSetting` (с fallback), и тех, что остались.
- Вывод gates.
- Путь к `bin\era-fnb-bridge.exe`, размер, GUI subsystem, версия.
- `doc/API-INVENTORY.md`, `doc/openapi/fnb-pos-api-v1.yaml`, `doc/UAT-FNB-STAGE1.md`.
- Короткий список того, что этап 2 (Wails app) сможет взять как есть: пакеты моста, контракт, офлайн-модель.

---

## 8. Источники (для решений §2.2–2.3)
- ДВС, буклет «Onlayn kassanın tətbiqi», 2026. С 01.01.2023 общепит рассчитывается через e-kassa, подключённую в реальном времени к ДВС. Фискальный ID ставит e-kassa, санкции 1000/3000/6000 AZN, отказ от карты там, где POS обязателен, тоже санкция: https://taxes.gov.az/uploads/2026/buklet/1_14.pdf
- ДВС, буклет по ƏDV 2026. Безнал общепита для льготы должен идти через POS-терминал, интегрированный с ККМ «vahid əməliyyat sistemində»: https://www.taxes.gov.az/uploads/2026/buklet/1_18.pdf
- Dishment, обзор NKA и POS (10.2026). Условие льготы: RRN в чеке NKA передаётся в ДВС. NMQ хранит данные офлайн до 7 дней: https://dishment.com/en/blog/nka-cash-register-vs-restaurant-pos
- Clopos: интеграция NBA. Fiscal port 9898, bank port 9999, флаг «Bank yoxdur», RRN обязателен, если банка в кассе нет. Возврат по карте только после банковского gün sonu, иначе фискальная отмена в той же смене: https://az.help.clopos.com/az/article/nba-smart-kassa-inteqrasiyasi-fiskal-1jl1r9j/
- Clopos: Omnitech (API v2, `IP:8989`, одна e-kassa на терминал): https://az.help.clopos.com/az/article/omnitech-smart-kassasinin-cloposa-inteqrasiyasi-1dnfk2o/ . CasPos (LAN, «İnteqrasiya prosesini başlat»): https://az.help.clopos.com/az/article/caspos-smart-kassasinin-cloposa-inteqrasiyasi-458jix/
- Мой Кассир × Omnitech: банковский терминал автономно или интегрированный с кассой Omnitech (PAX A35, A930 с докстанцией), порт 8989, integration@omnitech.az: https://help.moykassir.ru/integration-omnitech-az/
- PASHA Bank Smart Kassa (касса + принтер + POS в одном Android) и mPOS с интеграцией с кассой: https://www.pashabank.az/press_centre,1411/lang,az/ , https://sme.pashabank.az/acquiring
- Kapital Bank smart-kassa на Android (POS + касса): https://qafqazinfo.az/news/detail/kapital-bank-agilli-kassalari-istifadeye-verdi-264958 . Открытый API Birbank Business даёт только выписки POS, управлять терминалом через него нельзя: https://birbank.az/news/kapital-bank-api
- ABB, тендер на Android POS, «интегрируемые с ККМ кабелями»: https://abb-bank.az/haqqimizda/satinalmalar/musabiqelerin-elani/nezaret-kassa-aparatina-kabellerle-inteqrasiya-edilen-android-tipli-pos-terminallarin-satin-alinmasi
- Chrome Local Network Access (запрос разрешения на localhost с публичных сайтов, Chrome 142+): https://developer.chrome.com/blog/local-network-access
- Прецедент «веб-POS + локальный мост к терминалу»: Odoo IoT Box (Ingenico/Worldline по CTEP через IoT Box): https://www.odoo.com/documentation/19.0/applications/sales/point_of_sale/payment_methods/terminals/ingenico.html
