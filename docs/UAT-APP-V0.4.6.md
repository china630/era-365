# UAT ERA Lab Connector 0.4.6

Коннектор **0.4.6** (серверный P0 tenant, ротация Ed25519, ручная отправка по панелям, UI 0.4.5 хвосты). База: [`docs/era-lab-connector-v0.4.6-send-and-ui-cursor-prompt.md`](./era-lab-connector-v0.4.6-send-and-ui-cursor-prompt.md).

Скриншоты класть рядом с чеклистом (не в git).

## Установка / ключ обновлений

- [ ] **K1** 0.4.4 / 0.4.5 **не** обновляются на 0.4.6 автоматически (смена публичного ключа) — установка **вручную** на каждый ПК
- [ ] **K2** После ручной установки 0.4.6 автообновление 0.4.6 → тестовый 0.4.6.1 проходит с **новым** ключом
- [ ] **K3** Окно «Yeniləmə» на 0.4.4/0.4.5 показывает ошибку подписи — ожидаемо

## Server P0 (§1)

- [ ] **S1** После деплоя клиники: `heartbeat` / `config` / `update/check` → **200** (не `SATELLITE_ORG_UNBOUND`)
- [ ] **S2** ERA-зона зелёная; «Server siyasəti» не «—»

## Отправка по панелям (§3)

- [ ] **P1** На Lövhə статусы экземпляров: **Gözləyir / Qismən / Hazır / Göndərildi** (+ Qismən göndərildi)
- [ ] **P2** «Göndər» по панели; неполная без confirm → предупреждение; с confirm → SENT_PARTIAL
- [ ] **P3** «Hazır olanları göndər»: в confirm список Hazır (уйдут) и Qismən (только по галочке)
- [ ] **P4** Повторный ОАК «#2 / təkrar» получает **свои** значения (не копия первого)
- [ ] **P5** Группа **Sifarişsiz** без кнопок отправки; строки есть в Uyğunsuz
- [ ] **P6** **Düzəliş**: старое + новое, причина ≥3, аудит `result_corrected`
- [ ] **P7** Пациент остаётся на Lövhə до конца смены / «Növbəni bitir» (`includeOpen=1`)
- [ ] **P8** Клиника: заказ **IN_PROGRESS** → **RESULT_READY** когда все позиции SENT; частичный **Yayımla** только с confirm
- [ ] **P9** Статусбар «Server siyasəti: Əl ilə» (или Avtomatik / Qarışıq / Məlum deyil); клик → Bağlantı › Göndərmə rejimi (read-only)

## UI U1–U8

- [ ] **U1** Uyğunsuz: диалоги ID / bağla — compact ≤520 px, подписи полей
- [ ] **U2** Parametrlər: нет вкладки Dil; язык в Ümumi; PIN через Tətbiq et; stepper ID + Nümunə
- [ ] **U3** Uyğunsuz 1024×600: колонка Əməliyyat ~160 px, одна primary + ⋯, высота строки стабильна
- [ ] **U4** Gələnlər без дублей P-###### / ###### (один packetId)
- [ ] **U5** Деталь пакета: явные поля; `µmol/L` без ``; notes не `[object Object]`
- [ ] **U6** Növbə / Audit: словарные статусы и `audit.event.*` (нет сырых кодов)
- [ ] **U7** Cihazlar не «—» (или tooltip «Server köhnədir…»); LYMPH#/MXD#/NEUT# — ровная высота строк
- [ ] **U8** Dinləyicilər: выключенный UDP — серая точка «Söndürülüb», не зелёная

## Хвосты 0.4.5 (§5)

- [ ] Каркас 100vh; Esc в DialogFrame; точки статусбара; выход с логина; «Növbəni bitir» ≠ «Proqramdan çıx»

## Clinic companion

- [ ] Board API: `deviceNames`, панели по `orderItemId`, `unordered`, `includeOpen`
- [ ] `POST /api/lis/patients/:ref/send` и `/correct`; `sendPolicy` в `/api/lis/policy`

## Gates (локально)

- [ ] `gofmt -l .` · `go vet ./...` · `go test ./internal/... -p 2`
- [ ] frontend `npm run build` + `npx vitest run --maxWorkers=2`
- [ ] `npm run qa:ui -- --project=lab-connector --project=lab-connector-1024`
- [ ] `.\build.ps1` → `go run ./cmd/verify-exe` **0.4.6** · записать SHA256 и размер `bin/era-lab-connector.exe`
- [ ] clinic: jest §3.3 + `npx tsc --noEmit -p .`
