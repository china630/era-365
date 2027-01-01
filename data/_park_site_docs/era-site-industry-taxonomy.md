# ERA 365 — таксономия отраслей сайта (v4.1)

Дата: 02.12.2026 (Asia/Baku). Автор: Grok Bot по поручению Чингиза. Статус: **утверждено 2026-12-02** (Чингиз: 7 групп / 20 отраслей / 37 типов бизнеса и статусы — как есть). Идёт приложением к `era-site-v4-cursor-prompt.md` (§6A).

## 1. Что не так с текущим списком

Сейчас на сайте 12 плоских отраслей без группировки: Отели, Санатории, Клиники, Больницы, Рестораны, Банки, Лизинг+БОКТ, Розница, Опт, Автосервис, Логистика, Строительство. Проблемы:

1. **Список плоский и перекошен.** Пять из двенадцати — медицина и финансы («клиники / больницы / санатории», «банки», «лизинг+БОКТ»), а целые сегменты рынка Азербайджана отсутствуют: производство, торговые и сервисные компании (самые массовые клиенты ERA Core), лаборатории, недвижимость.
2. **«Лизинг и БОКТ» склеены**, хотя это разные типы организаций (`LEASING_COMPANY` и `BOKT` в коде банка) с разными пробелами готовности (ADR `bank-leasing-pawnshop-gaps`).
3. **Нет уровня «тип бизнеса».** Он есть в БД (`site_industry_presets`), но пресеты есть только у 4 отраслей из 12, на сайте виден один блок (у отелей).
4. **Нет честного «скоро».** Всё, что мы не обслуживаем (аптеки, стоматология, ломбарды), на сайте просто отсутствует, и список выглядит неполным; клиент не понимает, ждать ему или искать другую систему.
5. **Нет группировки в меню и на индексе.** 12 пунктов подряд в одну колонку.

## 2. Принципы новой таксономии

- **Три уровня:** группа (7) → отрасль (20) → тип бизнеса/пресет (37). Пресет — то, что подставляется в калькулятор.
- **Отрасль = «кто клиент», продукт = «что делает система».** Отрасль всегда собирается из продуктов и модулей каталога (13 продуктов, 115 модулей), новых продуктов не создаём.
- **Статус по факту кода**, из того, что уже есть в каталоге (`SiteCatalogMaturity`): `prod` → «Работает», `pilot` → «Пилот», `in_development` → «Скоро». Статус отрасли = худший из её основных продуктов/модулей (роль C); если основных продуктов нет (Производство, Госорганизации, Красота и фитнес и т.п.) — `maturityOverride` обязателен. Статус пресета — свой.
- **«Скоро» — только честно:** страница есть, показывает «что можно уже сейчас» (`servedNow`), без кнопки калькулятора, с заявкой «Нужна эта отрасль» → `/{loc}/demo?industry=…`; `noindex`, вне sitemap и основного блока `llms.txt` (отдельный раздел «In development»).
- **«Работает» не значит «ga»:** по `docs/editions/*.yaml` все продукты сейчас `mvp`, `pilot_ready: false`. Статусы витрины **утверждены 2026-12-02** как есть; не пересматривать. Если позже понадобится строже — меняется одним полем в БД, структура не меняется.
- Отрасль может быть показана в двух группах (`alsoGroupSlugs`), но у неё **один URL** и один canonical. Санатории: основная группа «Здоровье», дополнительно «Гостеприимство».
- Старые URL не ломаем: `/industries/leasing-nbco` → 301 на `/industries/nbco-mfi` (и ссылка на leasing); остальные 11 slug сохраняются.

## 3. Группы

| # | Группа (RU / AZ / EN) | Отраслей | Порядок |
|---|---|---:|---:|
| 1 | Гостеприимство и питание / Qonaqpərvərlik və iaşə / Hospitality & food | 2 | 10 |
| 2 | Здоровье и wellness / Sağlamlıq və wellness / Healthcare & wellness | 4 | 20 |
| 3 | Торговля и дистрибуция / Ticarət və distribusiya / Retail & distribution | 2 | 30 |
| 4 | Транспорт и авто / Nəqliyyat və avto / Transport & automotive | 2 | 40 |
| 5 | Строительство и недвижимость / Tikinti və daşınmaz əmlak / Construction & real estate | 2 | 50 |
| 6 | Финансы и кредит / Maliyyə və kredit / Finance & lending | 3 | 60 |
| 7 | Бизнес, производство и услуги / Biznes, istehsalat və xidmətlər / Business, manufacturing & services | 5 | 70 |

## 4. Сводная таблица: было → стало

| Группа | Отрасль (slug) | Статус | Было | Основные продукты | Пакеты | Типы бизнеса (статус) |
|---|---|---|---|---|---|---|
| Гостеприимство и питание | Отели (`hotels`) | Работает | Отели | Hotel PMS | Hotel City, Hotel Resort | Городской отель (Работает); Курортный отель (Работает); Мини-отель / апарт-отель (Работает); Хостел (по койко-местам) (Скоро) |
| Гостеприимство и питание | Рестораны и кафе (`restaurants`) | Работает | Рестораны и кафе | F&B POS | — | Кафе / ресторан (Работает); Ресторан с доставкой (Работает); Столовая / шведский стол (Пилот) |
| Здоровье и wellness (+Гостеприимство и питание) | Санатории (`sanatoriums`) | Пилот | Санатории | Hotel PMS, Clinic | Hotel Sanatorium | Санаторий (проживание + лечение) (Пилот); SPA / wellness-центр (Скоро) |
| Здоровье и wellness | Клиники и медцентры (`clinics`) | Пилот | Клиники | Clinic | — | Амбулаторная клиника (Пилот); Поликлиника с лабораторией и страховкой (Пилот); Физиотерапия и реабилитация (Пилот); Стоматология (Скоро) |
| Здоровье и wellness | Лаборатории и диагностика (`laboratories`) | Пилот | **нет** | Clinic | — | Диагностический центр / лаборатория (Пилот) |
| Здоровье и wellness | Больницы и стационары (`hospitals`) | Пилот | Больницы | Clinic | — | Дневной стационар (Пилот); Многопрофильная больница (полная HIS) (Скоро) |
| Торговля и дистрибуция | Розница (`retail`) | Пилот | Розница | Retail POS | Cash & warehouse | Розничный магазин (Пилот); Сеть магазинов (Пилот); Аптека (Скоро); Онлайн-продавец / маркетплейсы (Скоро) |
| Торговля и дистрибуция | Опт и дистрибуция (`wholesale`) | Работает | Опт | Wholesale | Trade & operations | Дистрибьютор / оптовый склад (Работает) |
| Транспорт и авто | Логистика и перевозки (`logistics`) | Работает | Логистика | Logistics | — | Перевозчик / автопарк (Работает); Курьерская доставка (Скоро) |
| Транспорт и авто | Автосервис (`auto-service`) | Работает | Автосервис | Auto Service | — | СТО / автосервис (Работает); СТО с закупкой запчастей (Работает) |
| Строительство и недвижимость | Строительство (`construction`) | Пилот | Строительство | Construction | — | Генподрядчик (Пилот); Субподрядчик (Пилот) |
| Строительство и недвижимость | Девелопмент и управление недвижимостью (`real-estate`) | Скоро | **нет** | — | — | — |
| Финансы и кредит | Банки (`banks`) | Пилот | Банки | Bank CBS | Banking Retail, Banking Universal | Розничный банк (Пилот); Универсальный банк (Пилот) |
| Финансы и кредит | Лизинговые компании (`leasing`) | Пилот | leasing-nbco (разделить) | Bank CBS | — | Лизинговая компания (Пилот) |
| Финансы и кредит | БОКТ, МФО и кредитные организации (`nbco-mfi`) | Пилот | leasing-nbco (разделить) | Bank CBS | — | БОКТ / МФО (Пилот); Ломбард (Скоро); Кредитный союз (Скоро) |
| Бизнес, производство и услуги | Производство (`manufacturing`) | Пилот | **нет** | — | Trade & operations | Производственное предприятие (Пилот) |
| Бизнес, производство и услуги | Торговые и сервисные компании (`business-services`) | Работает | **нет** | ERA Core | Cash & warehouse, HR & IFRS | Сервисная компания / агентство (Работает); Торговая компания / импортёр (Работает); Холдинг / группа компаний (Пилот) |
| Бизнес, производство и услуги | Госорганизации (`public-sector`) | Скоро | **нет** | — | — | — |
| Бизнес, производство и услуги | Красота и фитнес (`beauty-fitness`) | Скоро | **нет** | — | — | — |
| Бизнес, производство и услуги | Образование и курсы (`education`) | Скоро | **нет** | — | — | — |

Итого: было 12 плоских отраслей, стало **20 отраслей в 7 группах** (6 «Работает», 10 «Пилот», 4 «Скоро») и **37 типов бизнеса** (из них «Скоро»: хостел, SPA/wellness, стоматология, полная больница, аптека, онлайн-продавец, курьеры, ломбард, кредитный союз — 9).

Что добавилось: Лаборатории, Недвижимость (скоро), Производство, Торговые и сервисные компании, Госорганизации (скоро), Красота и фитнес (скоро), Образование (скоро); Лизинг и БОКТ разделены на две отрасли; «Клиники» переименованы в «Клиники и медцентры», «Логистика» — «Логистика и перевозки».

## 5. Детали по отраслям

### Отели — `hotels` · Работает

- Группа: Гостеприимство и питание
- AZ: Otellər · EN: Hotels
- Кратко (RU): Городские, курортные и мини-отели: брони, номера, уборка, каналы продаж
- Основные продукты (роль C): Hotel PMS
- Интеграции (I/O): F&B POS, ERA Core, Workforce, CRM, Retail POS
- Пакеты прайса: Hotel City, Hotel Resort
- Типы бизнеса:
  - **Городской отель** (`hotel_city`, Работает) — существует в БД. Prefill: `industry_hotel_pms, hotel_core, hotel_housekeeping, hotel_migration_pro, hotel_distribution`
  - **Курортный отель** (`hotel_resort`, Работает) — существует в БД; пакет Hotel Resort. Prefill: `bundle:Hotel Resort`
  - **Мини-отель / апарт-отель** (`hotel_mini`, Работает) — НОВЫЙ: масштаб 10 номеров, без каналов (утверждено 2026-12-02). Prefill: `industry_hotel_pms, hotel_core, hotel_housekeeping`
  - **Хостел (по койко-местам)** (`hostel_beds`, Скоро) — учёт койко-мест в PMS в docs не описан. Prefill: `нет prefill`
- Источники для контента: `docs/adr/hotel/common/hotel-module-taxonomy.md`; `docs/adr/hotel/common/hotel-channel-manager-pack.md`; `docs/MODULES_CATALOG.md#era-hotel-pms`; `docs/editions/hotel.yaml`

### Рестораны и кафе — `restaurants` · Работает

- Группа: Гостеприимство и питание
- AZ: Restoranlar və kafelər · EN: Restaurants & cafés
- Кратко (RU): Зал, кухня, доставка и склад в одной кассе
- Основные продукты (роль C): F&B POS
- Интеграции (I/O): ERA Core, Workforce, CRM, Retail POS
- Типы бизнеса:
  - **Кафе / ресторан** (`restaurant_cafe`, Работает) — существует в БД. Prefill: `industry_fnb_pos`
  - **Ресторан с доставкой** (`restaurant_delivery`, Работает) — НОВЫЙ: KDS + хаб доставки (M11, M13 DONE). Prefill: `industry_fnb_pos, fnb_kitchen_kds, fnb_delivery_hub`
  - **Столовая / шведский стол** (`canteen_buffet`, Пилот) — НОВЫЙ: ADR fnb-buffet-planner; Pilot UAT открыт. Prefill: `industry_fnb_pos, fnb_buffet_planner, fnb_recipes_bom`
- Источники для контента: `docs/MODULES_CATALOG.md#era-fnb-pos`; `docs/adr/fnb/common/fnb-buffet-planner.md`; `docs/adr/fnb/common/fnb-outlet-capabilities-and-gate.md`; `docs/editions/fnb.yaml`

### Санатории — `sanatoriums` · Пилот

- Группа: Здоровье и wellness; также в: Гостеприимство и питание
- AZ: Sanatoriyalar · EN: Sanatoriums
- Кратко (RU): Проживание и лечение на одной карте гостя: путёвка, процедуры, питание
- Основные продукты (роль C): Hotel PMS, Clinic
- Интеграции (I/O): F&B POS, Retail POS, ERA Core, Workforce, CRM
- Пакеты прайса: Hotel Sanatorium
- Типы бизнеса:
  - **Санаторий (проживание + лечение)** (`sanatorium_full`, Пилот) — из calcPrefill отрасли; ADR sanatorium-vnext. Prefill: `bundle:Hotel Sanatorium, industry_clinic, clinic_sanatorium`
  - **SPA / wellness-центр** (`spa_wellness`, Скоро) — preset `wellness` решён в ADR SV8, готовность в коде проверить. Prefill: `нет prefill`
- Источники для контента: `docs/adr/clinic/sanatorium/sanatorium-vnext.md`; `docs/adr/clinic/common/clinic-product-lines-and-presets.md`; `docs/adr/hotel/fo/hotel-sanatorium-sellable-packages.md`; `docs/NAFTA_SANATORIUM_UAT.md`

### Клиники и медцентры — `clinics` · Пилот

- Группа: Здоровье и wellness
- AZ: Klinikalar və tibb mərkəzləri · EN: Clinics & medical centres
- Кратко (RU): Запись, приём, электронная карта, анализы и касса клиники
- Основные продукты (роль C): Clinic
- Интеграции (I/O): ERA Core, Workforce, CRM, Retail POS
- Типы бизнеса:
  - **Амбулаторная клиника** (`clinic_outpatient`, Пилот) — существует в БД. Prefill: `industry_clinic, clinic_registry_emr`
  - **Поликлиника с лабораторией и страховкой** (`clinic_polyclinic`, Пилот) — НОВЫЙ из модулей Clinic. Prefill: `industry_clinic, clinic_registry_emr, clinic_lab, clinic_insurance`
  - **Физиотерапия и реабилитация** (`physio_rehab`, Пилот) — ADR clinic-physio-site-catalog; проверить. Prefill: `industry_clinic, clinic_nurse_roster`
  - **Стоматология** (`dental`, Скоро) — отдельной логики (зубная формула) в docs нет. Prefill: `нет prefill`
- Источники для контента: `docs/adr/clinic/common/clinic-product-lines-and-presets.md`; `docs/CLINIC_DOC_API_UI_AUDIT.md`; `docs/adr/clinic/common/clinic-physio-site-catalog.md`; `docs/editions/clinic.yaml`

### Лаборатории и диагностика — `laboratories` · Пилот

- Группа: Здоровье и wellness
- AZ: Laboratoriyalar və diaqnostika · EN: Laboratories & diagnostics
- Кратко (RU): Направления, штрихкоды проб, результаты с анализаторов и выдача пациенту
- Основные продукты (роль C): Clinic
- Интеграции (I/O): ERA Core, Workforce, CRM
- Типы бизнеса:
  - **Диагностический центр / лаборатория** (`diagnostic_center`, Пилот) — ADR lis-connector (MVP API 01.12.2026), UAT на живых анализаторах открыт. Prefill: `industry_clinic, clinic_lab`
- Источники для контента: `docs/adr/clinic/lis-connector.md`; `docs/adr/clinic/lab/clinic-diagnostic-catalog-db.md`; `docs/adr/clinic/common/clinic-product-lines-and-presets.md`

### Больницы и стационары — `hospitals` · Пилот

- Группа: Здоровье и wellness
- AZ: Xəstəxanalar və stasionarlar · EN: Hospitals & inpatient care
- Кратко (RU): Койки, госпитализация, посты медсестёр и назначения поверх клиники
- Основные продукты (роль C): Clinic
- Интеграции (I/O): ERA Core, Workforce, F&B POS, Retail POS, CRM
- Типы бизнеса:
  - **Дневной стационар** (`day_hospital`, Пилот) — ADR clinic-product-lines D2 `inpatient_day`; существует как prefill отрасли. Prefill: `industry_clinic, clinic_inpatient, clinic_nurse_roster`
  - **Многопрофильная больница (полная HIS)** (`hospital_full`, Скоро) — ADR D3: операционные, MAR, DRG — отдельный appendix, не заявлять. Prefill: `нет prefill`
- Источники для контента: `docs/adr/clinic/common/clinic-product-lines-and-presets.md`; `docs/adr/clinic/common/clinic-inpatient-mvp.md`; `docs/adr/clinic/common/clinic-inpatient-deferred-waves.md`

### Розница — `retail` · Пилот

- Группа: Торговля и дистрибуция
- AZ: Pərakəndə · EN: Retail
- Кратко (RU): Касса магазина, акции, склад и пополнение без ручных сверок
- Основные продукты (роль C): Retail POS
- Интеграции (I/O): ERA Core, CRM, Workforce, Wholesale, Data HUB
- Пакеты прайса: Cash & warehouse
- Типы бизнеса:
  - **Розничный магазин** (`retail_store`, Пилот) — существует в БД. Prefill: `industry_retail`
  - **Сеть магазинов** (`retail_chain`, Пилот) — НОВЫЙ: масштаб кассы, промо, автопополнение. Prefill: `industry_retail, retail_promotions, retail_omni_replenish`
  - **Аптека** (`pharmacy`, Скоро) — preset `pharmacy` упомянут в ADR (Outlet.preset); требования к лекарственному учёту в docs не описаны. Prefill: `нет prefill`
  - **Онлайн-продавец / маркетплейсы** (`marketplace_seller`, Скоро) — M10 Umico/Kaspi — webhook stub. Prefill: `нет prefill`
- Источники для контента: `docs/MODULES_CATALOG.md#era-retail-pos`; `docs/adr/clinic/common/clinic-product-lines-and-presets.md`; `docs/editions/retail.yaml`

### Опт и дистрибуция — `wholesale` · Работает

- Группа: Торговля и дистрибуция
- AZ: Topdan satış və distribusiya · EN: Wholesale & distribution
- Кратко (RU): Заказы оптовых клиентов, кредитные лимиты, сборка и ТТН
- Основные продукты (роль C): Wholesale
- Интеграции (I/O): ERA Core, Logistics, CRM, Workforce, Retail POS
- Пакеты прайса: Trade & operations
- Типы бизнеса:
  - **Дистрибьютор / оптовый склад** (`distributor`, Работает) — НОВЫЙ из модулей. Prefill: `industry_wholesale, wholesale_credit_limits, wholesale_pick_pack`
- Источники для контента: `docs/MODULES_CATALOG.md#era-wholesale`; `docs/adr/wholesale-domain-permissions-and-rbac.md`; `docs/adr/trade-context-daxili-xarici.md`

### Логистика и перевозки — `logistics` · Работает

- Группа: Транспорт и авто
- AZ: Logistika və daşımalar · EN: Logistics & freight
- Кратко (RU): Рейсы, автопарк, путевые листы, топливо и подтверждение доставки
- Основные продукты (роль C): Logistics
- Интеграции (I/O): ERA Core, Workforce, CRM, Wholesale, Auto Service
- Типы бизнеса:
  - **Перевозчик / автопарк** (`carrier_fleet`, Работает) — НОВЫЙ из модулей. Prefill: `industry_logistics, logistics_fuel_waybills, logistics_driver_mobile`
  - **Курьерская доставка** (`courier_lastmile`, Скоро) — отдельной логики маршрутизации курьеров в docs нет. Prefill: `нет prefill`
- Источники для контента: `docs/MODULES_CATALOG.md#era-logistics`; `docs/editions/logistics.yaml`

### Автосервис — `auto-service` · Работает

- Группа: Транспорт и авто
- AZ: Avtoservis · EN: Auto service
- Кратко (RU): Приёмка, заказ-наряды, посты, запчасти B2B и история автомобиля
- Основные продукты (роль C): Auto Service
- Интеграции (I/O): ERA Core, CRM, Workforce, Retail POS
- Типы бизнеса:
  - **СТО / автосервис** (`sto_garage`, Работает) — НОВЫЙ. Prefill: `industry_auto_service`
  - **СТО с закупкой запчастей** (`sto_parts`, Работает) — НОВЫЙ из модулей. Prefill: `industry_auto_service, auto_b2b_parts, auto_norm_tecdoc`
- Источники для контента: `docs/MODULES_CATALOG.md#era-auto-service`; `docs/adr/auto-domain-permissions-and-rbac.md`; `docs/editions/auto.yaml`

### Строительство — `construction` · Пилот

- Группа: Строительство и недвижимость
- AZ: Tikinti · EN: Construction
- Кратко (RU): Сметы, работы на объекте, акты КС-2/КС-3 и субподряд
- Основные продукты (роль C): Construction
- Интеграции (I/O): ERA Core, CRM, Workforce, Logistics, Wholesale
- Типы бизнеса:
  - **Генподрядчик** (`general_contractor`, Пилот) — из prefill отрасли + модули. Prefill: `industry_construction, construction_boq, construction_daily_logs, construction_schedule`
  - **Субподрядчик** (`subcontractor`, Пилот) — claim pack — construction-domain-boundaries. Prefill: `industry_construction, construction_daily_logs`
- Источники для контента: `docs/adr/construction-domain-boundaries.md`; `docs/adr/construction-estimate-hierarchy.md`; `docs/adr/construction-smeta-rate-engine.md`; `docs/products/ERA-Construction-Ecosystem-Promo.md`; `docs/editions/construction.yaml`

### Девелопмент и управление недвижимостью — `real-estate` · Скоро

- Группа: Строительство и недвижимость
- AZ: Developer və daşınmaz əmlakın idarəsi · EN: Real estate development & management
- Кратко (RU): Продажа объектов, аренда и эксплуатация зданий — на базе строительства, учёта и CRM
- Что можно уже сейчас (`servedNow`): Строительство + Учёт ERA Core + CRM
- Основные продукты (роль C): — (отрасль строится на общих продуктах)
- Интеграции (I/O): Construction, ERA Core, CRM
- Источники для контента: `docs/adr/construction-domain-boundaries.md`

### Банки — `banks` · Пилот

- Группа: Финансы и кредит
- AZ: Banklar · EN: Banks
- Кратко (RU): Ядро банка, депозиты, кредиты, платежи, AML и ДБО — Sandbox / Pilot
- Основные продукты (роль C): Bank CBS
- Интеграции (I/O): ERA Core, Workforce, CRM, Data HUB
- Пакеты прайса: Banking Retail, Banking Universal
- Типы бизнеса:
  - **Розничный банк** (`bank_retail`, Пилот) — пакет Banking Retail. Prefill: `bundle:Banking Retail`
  - **Универсальный банк** (`bank_universal`, Пилот) — пакет Banking Universal; включает banking_markets/pension/psa — показывать с пометкой «в разработке». Prefill: `bundle:Banking Universal`
- Источники для контента: `docs/MODULES_CATALOG.md#banking`; `docs/acceptance/Bank-Capability-Inventory.md`; `docs/editions/bank.yaml`; `docs/adr/bank-satellite-gap-analysis.md`

### Лизинговые компании — `leasing` · Пилот

- Группа: Финансы и кредит
- AZ: Lizinq şirkətləri · EN: Leasing companies
- Кратко (RU): Предметы лизинга, договоры, графики IFRS 16, выкуп и кабинет клиента
- Основные продукты (роль C): Bank CBS
- Интеграции (I/O): ERA Core, CRM, Workforce, Data HUB
- Типы бизнеса:
  - **Лизинговая компания** (`leasing_company`, Пилот) — тип организации LEASING_COMPANY; пробелы: ƏDV, GL начисления, страховка, изъятие. Prefill: `industry_banking, banking_loans, banking_collections, banking_dbo`
- Источники для контента: `docs/adr/bank/bank-leasing-pawnshop-gaps-2026-11-26.md`; `docs/adr/BANK-AUDIT-2026-11-25-v3.md`; `docs/adr/bank/README.md`

### БОКТ, МФО и кредитные организации — `nbco-mfi` · Пилот

- Группа: Финансы и кредит
- AZ: BOKT, MMC və kredit təşkilatları · EN: Non-bank lenders & microfinance
- Кратко (RU): Кредитный конвейер, групповые займы, ведомости сбора, просрочка и кабинет клиента
- Основные продукты (роль C): Bank CBS
- Интеграции (I/O): ERA Core, CRM, Workforce, Data HUB
- Типы бизнеса:
  - **БОКТ / МФО** (`bokt_mfi`, Пилот) — тип BOKT; JLG, collection sheets, PAR30. Prefill: `industry_banking, banking_loans, banking_collections, banking_cash, banking_dbo`
  - **Ломбард** (`pawnshop`, Скоро) — план доработок, код не менялся (bank-leasing-pawnshop-gaps). Prefill: `нет prefill`
  - **Кредитный союз** (`credit_union`, Скоро) — enum CREDIT_UNION есть, гейтов и продукта нет. Prefill: `нет prefill`
- Источники для контента: `docs/adr/bank/bank-leasing-pawnshop-gaps-2026-11-26.md`; `docs/adr/BANK-AUDIT-2026-11-25-v3.md`; `docs/adr/bank/00-gap-vs-cbs-benchmarks.md`

### Производство — `manufacturing` · Пилот

- Группа: Бизнес, производство и услуги
- AZ: İstehsalat · EN: Manufacturing
- Кратко (RU): Спецификации, выпуск, незавершённое производство, склад и себестоимость
- Основные продукты (роль C): — (отрасль строится на общих продуктах)
- Интеграции (I/O): ERA Core, Wholesale, Logistics, Workforce, CRM
- Пакеты прайса: Trade & operations
- Типы бизнеса:
  - **Производственное предприятие** (`manufacturer`, Пилот) — Finance: Manufacturing MVP Tier 2+, WIP 201→203→204. Prefill: `foundation, manufacturing, inventory, cash_bank_pro`
- Источники для контента: `docs/MODULES_CATALOG.md#era-finance-core`; `docs/editions/finance.yaml`; `web: landing-ecosystem-data.ts (manufacturing)`

### Торговые и сервисные компании — `business-services` · Работает

- Группа: Бизнес, производство и услуги
- AZ: Ticarət və xidmət şirkətləri · EN: Trading & service companies
- Кратко (RU): Учёт NAS/MMUS, касса и банк, кадры, налоги и CRM для любого бизнеса
- Основные продукты (роль C): ERA Core
- Интеграции (I/O): CRM, Workforce, Data HUB
- Пакеты прайса: Cash & warehouse, HR & IFRS
- Типы бизнеса:
  - **Сервисная компания / агентство** (`service_company`, Работает) — НОВЫЙ: ERA Core + кадры + касса/банк. Prefill: `foundation, hr_full, cash_bank_pro`
  - **Торговая компания / импортёр** (`trading_importer`, Работает) — НОВЫЙ: склад + Trade Pro (BGD, HS). Prefill: `foundation, inventory, cash_bank_pro, trade_pro`
  - **Холдинг / группа компаний** (`holding_group`, Пилот) — НОВЫЙ: консолидация, IFRS. Prefill: `foundation, consolidation_pro, ifrs_mapping`
- Источники для контента: `docs/MODULES_CATALOG.md#era-finance-core`; `docs/editions/finance.yaml`; `web: pricing-storefront-copy.ts`

### Госорганизации — `public-sector` · Скоро

- Группа: Бизнес, производство и услуги
- AZ: Dövlət təşkilatları · EN: Public sector
- Кратко (RU): Бюджет, обязательства и учёт для госструктур — в разработке
- Что можно уже сейчас (`servedNow`): ERA Core; модуль «Бюджет B2G» — API, UAT открыт
- Основные продукты (роль C): — (отрасль строится на общих продуктах)
- Интеграции (I/O): ERA Core
- Источники для контента: `docs/MODULES_CATALOG.md#era-finance-core (Org budget B2G)`; `docs/adr/asan-sima-gov-signature.md`

### Красота и фитнес — `beauty-fitness` · Скоро

- Группа: Бизнес, производство и услуги
- AZ: Gözəllik və fitnes · EN: Beauty & fitness
- Кратко (RU): Онлайн-запись, абонементы и касса — на базе Retail POS, записи и CRM
- Что можно уже сейчас (`servedNow`): Retail POS + «Онлайн-запись» + CRM (без отдельных абонементов)
- Основные продукты (роль C): — (отрасль строится на общих продуктах)
- Интеграции (I/O): Retail POS, CRM, ERA Core
- Источники для контента: `docs/MODULES_CATALOG.md#platform-add-ons`

### Образование и курсы — `education` · Скоро

- Группа: Бизнес, производство и услуги
- AZ: Təhsil və kurslar · EN: Education & training
- Кратко (RU): Группы, оплаты и кабинет ученика — на базе учёта, CRM и портала клиента
- Что можно уже сейчас (`servedNow`): ERA Core + CRM + «Кабинет клиента»
- Основные продукты (роль C): — (отрасль строится на общих продуктах)
- Интеграции (I/O): ERA Core, CRM
- Источники для контента: `docs/MODULES_CATALOG.md#platform-add-ons`

## 6. Что менять в БД

- Новая таблица `site_industry_groups` (`slug`, `names`, `descriptions`, `sortOrder`, `visibility`).
- `site_industries`: + `groupSlug` (FK), `alsoGroupSlugs Json`, `servedNow Json` (текст «что уже можно» для «Скоро», `{az,ru,en}`), `slugAliases Json` (старые slug для 301), `summary/pains/solutions/faq/seo/contentStatus/contentSources` (из §4.3 промпта).
- `site_industry_presets`: + `maturity SiteCatalogMaturity?` (если пусто — наследует от отрасли), `contentSources Json`.
- `SiteIndustryItem` — как есть (роль C/I/O + `moduleKey`); для новых отраслей заполнить по таблице §5; для «Скоро» — только I/O.
- Сид — fill-if-empty; старые 12 `SiteIndustry` не пересоздавать, а дополнять; `leasing-nbco` → создать `leasing` и `nbco-mfi`, у `leasing-nbco` оставить alias и скрыть (`visibility=HIDDEN`), не удалять.

## 7. Меню и индекс отраслей (кратко; полная спецификация в промпте §9A)

- Мегаменю «Отрасли»: слева 7 групп, справа отрасли выбранной группы (имя, статус-чип, одна строка), превью набора продуктов; «Скоро» — серым в конце группы. Мобильное: аккордеон по группам.
- `/{loc}/industries`: якорная навигация по группам, секции с H2, карточки отраслей (summary, чип статуса, иконки продуктов, подписанная цена доступа «от 29 AZN/мес»), под ними чипы типов бизнеса; внизу полоса «Скоро» и CTA «Нужной отрасли нет в списке?» → `/demo`.
