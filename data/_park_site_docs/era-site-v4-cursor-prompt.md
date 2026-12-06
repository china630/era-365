# ERA 365 — сайт v4.1: единый промпт для Cursor

Дата: 02.12.2026 (Asia/Baku), ревизия v4.1 (таксономия утверждена 2026-12-02; контент собирает Cursor из ADR; бренд-ассеты в `docs/brand`). Основа — свежий аудит живого https://era-365.online (02.12.2026, 20:30–20:50 Asia/Baku) и кода `era-orchestrator` на коммите `d1523b700a` (merge #504, 02.12.2026 18:24 Asia/Baku).
Язык работы — русский, локали сайта az / ru / en. Файл самодостаточный: прочитай целиком, потом работай по шагам §11. Предыдущие промпты (v3.1 и раньше) — только справка; если спорят с этим файлом, действует этот.

Почему v4. Чингиз после выкладки v3.1:
- страницы продуктов повторяют главную (мини-карта сверху, «Соседи на схеме» внизу, общий FAQ с подписью «Частые вопросы — Clinic»);
- на плашке модуля голая цифра, непонятно, что это, и нет ни слова о том, что модуль делает;
- страница отрасли — только карта и список названий, без описания;
- калькулятор не работает до конца;
- всё содержимое должно жить в БД, тексты брать из ADR/доков, а не придумывать в коде.

---

## 0. Что прочитать перед работой

В `D:\My Projects\era-ecosystem\docs\`:

1. **Этот файл.**
2. `era-site-v4-content-seed-draft.json` — **только структура, пример и запасной вариант**, не источник истины. В нём черновик az/ru/en для 115 модулей, 13 продуктов и отраслей плюс раздел `taxonomy` (группы/отрасли/пресеты, §6A). Источник каждого блока — в `source` (`site` / `adr` / `catalog` / `draft`), всё `review: draft`. Реальный контент собираешь **ты сам из ADR и доков** по §4A; draft-файл берёшь, только если для поля не нашлось источника, и такие поля честно помечаешь.
2a. `era-site-industry-taxonomy.md` — таксономия отраслей, **утверждено 2026-12-02** (7 групп → 20 отраслей → 37 типов бизнеса и статусы — как есть). Реализуется по §6A и §9A, не пересматривать.
2b. `docs/brand/` (+ `docs/brand/README.md`) — бренд-ассеты от Вики, канонические имена уже проставлены (§4B). Сам ничего не рисуй и не переименовывай.
3. `era-site-v3-cursor-prompt.md` — цвета, мобилка, a11y, «что не трогать» (§13–§17 действуют и в v4).
4. Макеты `era-product-page-v3-mock.html`, `era-calculator-v3-mock.html`, `era-menu-v3-mock.html` — визуальный язык. **Структура страницы продукта и отрасли теперь — по §5 и §6 этого файла**, не по макету v3 (из макета убрать карту и дубли).
5. Контент-источники для сверки: `MODULES_CATALOG.md`, `PLATFORM_ADDONS.md`, `SATELLITE_DOCUMENTATION.md`, `READINESS_MATRIX.md`, `HOSPITALITY_FINANCE_BOUNDARY.md`, `editions/*.yaml`, `adr/hotel-module-taxonomy.md`, `adr/hotel-channel-manager-pack.md`, `adr/fnb-buffet-planner.md`, `adr/workforce-seat-licensing.md`, `adr/construction-*`, `adr/clinic-*`, `acceptance/Bank-Capability-Inventory.md`, `products/ERA-Construction-Ecosystem-Promo.md`.

Код (пути проверены 02.12.2026):

- Продукт: `apps/web/app/[locale]/satellites/[slug]/page.tsx` → `apps/web/components/satellites/product-page-view.tsx` (живой). `satellite-page-view.tsx` — старый, на роут не подключён.
- Отрасль: `apps/web/app/[locale]/industries/[slug]/page.tsx`, индекс `apps/web/app/[locale]/industries/page.tsx`.
- Калькулятор-мастер: `apps/web/app/[locale]/calculator/page.tsx` → `apps/web/components/calc/calc-wizard-view.tsx`, `calc-sticky-quote.tsx`.
- Старый калькулятор: `apps/web/app/calc/page.tsx` → `apps/web/components/calc/calc-page-view.tsx`; `apps/web/app/[locale]/calc/page.tsx` — редирект на `/calc`.
- Логика цены: `apps/web/lib/pricing/quote-calculator.ts`, `quote-selection.ts`; пресеты-фолбэк `apps/web/lib/site/calc-wizard-fallback-presets.ts`.
- Тексты в коде, которые надо перенести в БД: `apps/web/lib/i18n/product-page-copy.ts`, `satellite-page-copy.ts`, `satellite-page-copy-en.ts`, `landing-ecosystem-data.ts`, `pricing-storefront-copy.ts`, `calc-copy.ts`, `site-nav-copy.ts`, `apps/web/messages/{az,ru,en}.json`.
- SEO: `apps/web/lib/site/site-metadata.ts`, `apps/web/components/site/site-json-ld.tsx`, `apps/web/app/sitemap.ts`, robots — найди `app/robots.ts` или middleware.
- БД: `packages/database/prisma/schema.prisma`; сиды `packages/database/prisma/lib/core/site-catalog-seed.ts`, `site-industry-presets-seed.ts`, `site-architecture-edges-seed.ts`, `pricing-module-seed.ts`, `pricing-catalog-canon.ts` (`CAPACITY_DRIVERS`, `CLINIC_MODULE_CAPACITY`).
- Настройки: `apps/api/src/system-config/system-config.service.ts`.
- Публичный API: `/api/public/site-catalog`, `/api/public/pricing` (на apex), `https://api.era-365.online/v1/public/...` (шлюз). Не ломать.

---

## 1. Жёсткие правила

1. **Не коммить и не деплоить.** Чингиз сам делает UAT, коммит и «ship + push».
2. Настройки — только в БД (`system_config` / `SystemConfigService`). **Никаких новых ключей в `.env`.**
3. **Контент и SEO — только в БД, и каждый текст с источником (`contentSources`, §4A).** В коде остаются только подписи интерфейса (кнопки, заголовки секций, единицы). Описания продуктов/модулей/отраслей, FAQ, meta title/description, тексты llms.txt — из БД через публичный API. Никаких `locale === "ru" ? … : …` с маркетинговым текстом в TSX.
4. **Цифры не выдумывать.** Цены — только из `pricing_modules` / `PricingBundle` / `CAPACITY_DRIVERS` через `/api/public/pricing`. Клиентов, логотипы, отзывы, «N компаний» не добавлять.
5. Миграции — **только create**: `prisma migrate dev --create-only --name site_content_v4`, затем проверить SQL глазами: допустимы только `CREATE TABLE`, `ALTER TABLE … ADD COLUMN … DEFAULT`, `CREATE INDEX`. Никаких `DROP`, `RENAME`, `migrate reset`, `db push`.
6. Сиды — **fill-if-empty** (как уже сделано в `site-catalog-seed.ts`): пишем только в пустые поля, правки из админки не перетираем. Повторный запуск сида ничего не меняет.
7. Тесты — только точечные, максимум 2 воркера. PATH, Node, Docker не трогать.
8. Не чинить копии в `node_modules/@era365/...` и `packages/database/generated`.

---

## 2. Что показал аудит 02.12.2026 (коротко)

Коды ответов: все 89 проверенных URL (3 локали × главная/продукты/отрасли/тарифы/калькулятор/контакты/help/terms/privacy/status/partners) — 200; `/` → 308 `/az`; `/az/calc` → 307 `/calc`; `/az/register-org` → 308 на `app.era-365.online`; `/az/nonexistent` → 404 (ок).

### 2.1 Критично
1. **Калькулятор-мастер падает.** `/az|ru|en/calculator` (режим «Подобрать за меня» — он по умолчанию и на него ведут ВСЕ кнопки «Калькулятор» в шапке, «Рассчитать подписку», «Подобрать под мою отрасль») показывает белый экран «Application error». Консоль: `TypeError: (0, u.applyCatalogPreset) is not a function`.
   **Причина найдена:** в `apps/web/lib/pricing/` рядом с `.ts` лежат **закоммиченные устаревшие** `quote-selection.js`, `quote-selection.js.map`, `quote-selection.d.ts`, `quote-calculator.js`, `.js.map`, `.d.ts` (от 11.11.2026). Webpack/Next резолвит `.js` раньше `.ts`, поэтому в бандл попадает старый `quote-selection.js`, где нет `applyCatalogPreset` (функция добавлена в `.ts` 30.11). Работает только `?mode=build`.
2. **Контента в БД нет вообще.** В живом `site-catalog`: у 12 из 13 продуктов пустые `descriptions`/`tagline`/`body` (есть только у ERA Core); у всех 115 модулей пустые `descriptions`; имена модулей только английские во всех локалях («Laboratory», «Inpatient / bed management» на /ru и /az); у всех 12 отраслей пустые `descriptions`/`body`. Поэтому на сайте «Описание скоро появится в каталоге», а meta description продукта = «Подробное описание появится позже. Ниже — список модулей.»
   При этом готовые тексты лежат в коде (`satellite-page-copy.ts`, `landing-ecosystem-data.ts`, `pricing-storefront-copy.ts`) и не используются на живых страницах.

### 2.2 Страница продукта (`product-page-view.tsx`)
3. Карта системы два раза: в hero справа (`<ArchitectureMap variant="product">`) и внизу «Соседи на схеме» — дубль главной. Убрать обе.
4. FAQ = первые 4 вопроса с главной (`landingCopy.faq.items.slice(0, 4)`) под заголовком «Частые вопросы — Clinic». Вопросы не про продукт. Убрать; FAQ только свой, из БД.
5. **Число на плашке модуля** — это `pricePerMonth` из `/api/public/pricing` (`industryGroups[].modules[]`), т.е. цена модуля в AZN в месяц. Выводится крупно и без единиц (`fmtAzn(mod.pricePerMonth)`), а единицы спрятаны мелкой строкой ниже («фиксированная плата · AZN/мес»). Для Workforce выводится «0», хотя цена 2/4/6 AZN за сотрудника; для `platform_payments` «0», хотя это 1,5% от оборота. Для EMR/стационара/санатория не сказано, что внутри 5 кабинетов/коек и дальше 19 AZN.
6. Описание модуля не выводится, потому что `descriptions` пустые.
7. В блоке «Интеграции» соседи дублируются (у Clinic: Hotel PMS ×2, CRM ×2) — рёбра разных `kind` к одному продукту выводятся отдельными карточками.
8. Группы модулей Hotel PMS захардкожены в `HOTEL_MODULE_GROUPS`, хотя в БД есть `groupKey`/`groupNames`.
9. `quoteLineLabel` подставляет русское «Номера сверх лимита» во всех локалях.
10. «Преимущества» берутся резкой `tagline` по точкам, при пустой — три общих фразы-заглушки, одинаковые для всех продуктов.

### 2.3 Страница отрасли (`industries/[slug]/page.tsx`)
11. Есть только H1, карта и список названий продуктов «Смотреть продукт». Описания нет (пусто в БД), болей/решений нет. Внизу публично висит служебная строка `stubNote` («Полное содержимое страницы отрасли — на следующем этапе»).
12. Тексты кнопок и «Типы бизнеса» захардкожены тернарниками по локали; блок типов бизнеса — только для hotels, хотя пресеты в БД (`industryPresets`) уже есть для clinics, restaurants, retail и др.
13. Вторичный цвет `#7F8C8D` вернулся (не проходит AA) — должен быть `#5A6A75`.

### 2.4 Калькуляторы
14. Два калькулятора с разной логикой и UI: мастер `/{loc}/calculator` (падает) и старый `/calc` (работает). `/ru/calc` редиректит на `/calc` и теряет язык — пользователь из RU попадает в AZ (язык берётся из cookie, по умолчанию az).
15. Мастер в режиме «Собрать самому» (единственный рабочий): имена модулей только английские, без описаний; строка доступа сломана: «29 AZN · · 29 AZN/мес · приложение и 5 включено, далее 4 AZN» (двойная точка, нет единицы «номеров»); нет пакетов City/Resort/Sanatorium, нет Workforce, Data HUB и платформенных модулей, нет годовой оплаты; «Получить предложение» без пояснения, «PDF и письмо — позже» висит публично.
16. Старый `/calc`: суммы сходятся с каноном — проверено кликами: «Yalnız uçot» 29; «Otel City» 171,40 (5 номеров; при 20 номерах 231,40 = 171,40 + 15 × 4); «Otel Resort» 255,20; «Sanatoriya» 424,48; «Klinika» 97; «ERA Kafe» 29; «Mağaza» 58; годовая −20%: City 171,40 → 137,12; ссылка «Скопировать» (`?q=`) восстанавливает ту же смету. Но: в описаниях продуктов служебные ключи и жаргон («XOR: platform_delivery vs fnb_delivery_hub», «Kommersiya ABS deyil»), нет описаний модулей отраслей, при годовой оплате строки сметы показывают цены без скидки, а итог — со скидкой.
17. `/calc` не имеет своих meta (title «ERA 365 Orchestrator», description «İdarəetmə planı — identiklik, billing…»), нет canonical/hreflang/OG.

### 2.5 SEO и AI-поиск (детально — §8)
18. `og:image` нет ни на одной странице; `favicon.ico` → 404 (папки `apps/web/public` нет).
19. `/llms.txt` и `/llms-full.txt` → 404.
20. JSON-LD: на главной только `Organization`; на продукте `SoftwareApplication` без `offers` и с описанием-заглушкой; на отрасли `Product` (неверный тип для страницы-решения); нигде нет `BreadcrumbList` и `FAQPage`; на `/pricing` JSON-LD нет.
21. `/{loc}/calculator`: title/description главной и **canonical указывает на `/{loc}`** (страница сама себя деиндексирует). При этом в sitemap она есть — и падает.
22. `/{loc}/help`: нет `<h1>`, нет `FAQPage`; description — «Control plane экосистемы ERA…» (внутренний жаргон).
23. Отрасли: 256–265 слов в HTML, одна `<h2>` — тонкий контент.
24. sitemap.xml: 112 URL, hreflang есть, но без `<lastmod>`; содержит `/calc` без локали и падающие `/{loc}/calculator`.
25. robots.txt: разрешает всё, кроме `/login`, `/workspace`, `/super-admin`, `/register-org`, `/api/`; явных правил для AI-ботов нет (не блокируются — GPTBot/ClaudeBot/PerplexityBot/Google-Extended получают 200). `Host:` — нестандартная директива Яндекса, не мешает.
26. Главная: `Cache-Control: private, no-cache, no-store` — страница не кэшируется CDN; CLS на мобильной главной 0,159 (норма < 0,1); JS ≈ 500 КБ на каждую страницу. LCP в лабораторном замере 0,65–0,78 с — ок.
27. Meta description отраслей одинаковая для всех («Готовые наборы продуктов под ваш сектор»).

Что работает и не трогать: hreflang az/ru/en/x-default и canonical на локалевых страницах, `<html lang>`, один H1 на продукте/главной, контент рендерится на сервере (SSR), мобильные 390 px без горизонтального скролла.

---

## 3. Шаг 0 — срочный фикс калькулятора (сделать первым)

1. Удалить из git и с диска: `apps/web/lib/pricing/quote-selection.js`, `quote-selection.js.map`, `quote-selection.d.ts`, `quote-calculator.js`, `quote-calculator.js.map`, `quote-calculator.d.ts`. Проверить поиском, что никто не импортирует их явно по `.js` (в т.ч. `apps/api`, `packages/*`). Если API или другой пакет на них опирается — перенести общий код в пакет, а не держать `.js` рядом с `.ts`.
2. Найти и удалить другие такие пары в `apps/web` (`*.js` рядом с одноимённым `*.ts`/`*.tsx`, не в `node_modules`/`.next`). Список — в отчёт.
3. Добавить в `.gitignore` `apps/web/lib/**/*.js`, `*.js.map`, `*.d.ts` (кроме осознанных исключений), чтобы компилят не возвращался.
4. Приёмка: `/az/calculator`, `/ru/calculator?mode=pick&industry=hotels&preset=hotel_city`, `/en/calculator` открываются без ошибок в консоли; пресет «Городской отель» + 20 номеров даёт **231,40 AZN/мес**, сегодня 0.

---

## 4. БД: что добавить (одна create-only миграция `site_content_v4`)

Поля `names/descriptions/tagline/body` у `SatellitePublicProfile`, `PricingModulePublicProfile`, `SiteIndustry` **уже есть** — их надо заполнить, а не дублировать. Добавляем только недостающее.

### 4.1 `SatellitePublicProfile` (`satellite_public_profiles`)
- `summary Json @default("{}")` — фактическая выжимка 1–2 предложения `{az,ru,en}` (для hero, meta, llms.txt).
- `features Json @default("{}")` — `{az:[..],ru:[..],en:[..]}`, 3–5 пунктов «Что делает».
- `audience Json @default("{}")` — «Для кого».
- `faq Json @default("[]")` — `[{q:{az,ru,en}, a:{az,ru,en}}]`, ответ — простой текст без HTML.
- `seo Json @default("{}")` — `{title:{az,ru,en}, description:{az,ru,en}, ogImageUrl?:string, noindex?:boolean}`.
- `contentStatus String @default("draft")` — `draft | approved`. Публичный API отдаёт тексты только при `approved`; при `draft` — пусто (фолбэк §5.6). Так черновик не уйдёт в прод без Чингиза.

### 4.2 `PricingModulePublicProfile` (`pricing_module_public_profiles`)
- `priceModel String @default("fixed")` — `fixed | gate | capacity | per_person | per_unit | usage | take_rate | one_shot | included`.
- `priceUnit Json @default("{}")` — единица для подписи `{az:"otaq",ru:"номер",en:"room"}`, где применимо.
- `priceNote Json @default("{}")` — короткое пояснение, напр. «5 кабинетов включено, далее 19 AZN».
- `features Json @default("{}")` — 2–4 пункта (опционально, для раскрытия плашки).
- `contentStatus String @default("draft")`.
Цена в профиль **не копируется** — всегда из `pricing_modules.price_per_month` / канона. Для `per_person`, `take_rate`, `usage`, `capacity` значения (2/4/6, 1,5%, 19 AZN сверх 5) брать из канона прайса (`pricing-catalog-canon.ts` / `quotaUnitPricing` / `meterUnitPricing` в `/api/public/pricing`); если какого-то значения в API нет — добавить его в публичный pricing-ответ из канона, а не писать в текст.

### 4.3 `SiteIndustry` (`site_industries`)
- `summary Json`, `pains Json @default("[]")` (`[{az,ru,en}]`), `solutions Json @default("[]")`, `faq Json @default("[]")`, `seo Json @default("{}")`, `contentStatus String @default("draft")`.
- Модули по отрасли уже есть через `SiteIndustryItem` (`moduleKey`, роль C/I/O) — использовать их, не плодить новую таблицу.
- Поля группировки и статуса — по §6A (`groupSlug`, `alsoGroupSlugs`, `servedNow`, `slugAliases`) + таблица `site_industry_groups`; у `SiteIndustryPreset` — `maturity`.
- Во **все** контентные профили (`SatellitePublicProfile`, `PricingModulePublicProfile`, `SiteIndustry`, `SiteIndustryPreset`) добавить `contentSources Json @default("[]")` — массив `{path, heading?, note?}`.

### 4.4 Новая таблица `SitePageMeta` (`site_page_meta`) — SEO статичных страниц
```
model SitePageMeta {
  pageKey     String   @map("page_key")   // home | satellites | industries | pricing | calculator | contact | demo | help | partners | status | terms | privacy
  locale      String                       // az | ru | en
  title       String
  description String
  ogImageUrl  String?  @map("og_image_url")
  noindex     Boolean  @default(false)
  faq         Json     @default("[]")      // для help/pricing → FAQPage
  updatedAt   DateTime @updatedAt @map("updated_at")
  @@id([pageKey, locale])
  @@map("site_page_meta")
}
```
Сид — fill-if-empty, тексты: нынешние title/description из кода + новые для `calculator`, `help` (без слова «control plane»).

### 4.5 `system_config` (через SystemConfigService, не `.env`)
- `site.seo.organization` — `{name:"ERA 365", legalName?, url, logoUrl, sameAs:[]}` (logo/sameAs заполняет Чингиз; пусто — не выводить).
- `site.seo.defaultOgImageUrl` — дефолтная OG-картинка.
- `site.seo.aiCrawlers` — `{allow:["GPTBot","OAI-SearchBot","ChatGPT-User","ClaudeBot","Claude-User","PerplexityBot","Google-Extended","Applebot-Extended","CCBot"], disallow:[]}`; по умолчанию все разрешены.
- `site.llms.intro` — `{az,ru,en}` вводный абзац для llms.txt.

### 4.6 Сид контента (механика)
- Загрузчик `packages/database/prisma/lib/core/site-content-v4-seed.ts` читает **файл, который собираешь ты по §4A**: `packages/database/prisma/data/site-content-v4.json` (структура — как в `era-site-v4-content-seed-draft.json`, плюс `contentSources` у каждого элемента).
- Fill-if-empty; `contentStatus = draft` для всего. В отчёте — как Чингизу перевести в `approved` (админка или SQL по списку).
- Тексты, которые сейчас лежат в `satellite-page-copy*.ts` и `landing-ecosystem-data.ts`, — второй по приоритету источник после ADR (если ADR молчит).
- Служебные ключи (`platform_delivery`, `XOR`, `hotel_core`, `SKU`) в публичные тексты **не переносить** — переписать человеческими словами.

### 4A. Шаг «Собрать контент из ADR и доков» (делаешь ты, не копируешь наш draft)

Цель: наполнить БД на az/ru/en по каждому продукту (13), модулю (115), отрасли (20, §6A), типу бизнеса (37) — со ссылкой на документ-источник.

1. **Просканируй** (в таком порядке приоритета): `docs/adr/**` (в т.ч. `adr/bank/`, `adr/clinic/`, `adr/crm/`), `docs/MODULES_CATALOG.md`, `PLATFORM_ADDONS.md`, `SATELLITE_DOCUMENTATION.md`, `HOSPITALITY_FINANCE_BOUNDARY.md`, `READINESS_MATRIX.md`, `docs/editions/*.yaml`, `docs/acceptance/*`, `docs/products/*`, `docs/commercial/*`, а также `era-*/PRD.md` и `era-*/doc/DELIVERY-*.md` каждого приложения. Не лезь в `node_modules`, `generated`, `.next`.
2. **Извлеки по каждой сущности:** что делает (3–5 пунктов), для кого, чем отличается, что входит/не входит, ограничения и честный статус (MVP / Pilot / в разработке — по `editions` и `acceptance`), для отрасли — боли и решения, типы бизнеса; для модуля — одна строка «что делает» (≤ 110 символов) и `priceNote` (что включено в цену).
3. **Пиши своими словами, не копируй абзацы.** Тон — спокойный, деловой, факты. Язык источников разный (ru/en/az) — переводи на все три локали, имена брендов/продуктов не переводить. Убирай внутренний жаргон: ключи, SKU, `XOR`, `CP`, `satellite`, названия таблиц, «H-BL-…», «FIN-…».
4. **У каждого элемента обязателен `contentSources`:** минимум один `{path, heading}` реального файла, откуда взят факт. Нет источника → не выдумывай: возьми поле из `era-site-v4-content-seed-draft.json` (если есть) и поставь `contentSources: [{note:"seed-draft, источник не найден"}]` и `review: unsourced`; все такие элементы перечисли в отчёте.
5. **Цены и числа:** цены, лимиты и единицы — только из `/api/public/pricing` и `pricing-catalog-canon.ts`. Если число из ADR расходится с каналом (пример: Channel Manager 39 AZN — совпадает) — берёшь прайс и записываешь расхождение в `doc/SITE-CONTENT-V4-SOURCES.md`.
6. **Честность готовности:** нельзя писать «готово к продаже», «сертифицировано», «ga», если `editions/*.yaml` говорит `mvp`/`pilot_ready:false`. Банк: Sandbox / Pilot, не коммерческая АБС. Для модулей в разработке (в т.ч. `banking_markets`, `banking_pension`, `banking_psa`) — `maturity = in_development` и фраза «в разработке».
7. **Отчёт по контенту:** создай `doc/SITE-CONTENT-V4-SOURCES.md` — таблица «элемент → локали → источники → статус (sourced / unsourced) → расхождения с draft и с прайсом». Это то, что проверит Чингиз перед `approved`.
8. Все записи в БД идут через сид (fill-if-empty) с `contentStatus = draft`; на сайт попадает только `approved`.

### 4B. Бренд-ассеты (уже лежат в `docs/brand/`, НЕ генерировать)

Вектор пришёл от Вики 02.12.2026 (Montserrat в кривых, RGB). Канонические имена и правила — ниже и в `docs/brand/README.md`. Оригинальные имена и zip — в `docs/brand/source/` (`ERA365_logo_vector.zip`).

**Канонические файлы (брать эти имена, не имена из zip):**

| Файл в `docs/brand/` | Назначение |
|---|---|
| `logo.svg` (есть `.png`, `.pdf`) | Горизонтальный логотип: знак + «ERA 365». Светлый фон (шапка, светлый футер) |
| `logo-on-dark.svg` (`.png`) | То же для **тёмного фона** (белый текст, светлее синие). OG, тёмный футер. Не класть на светлый фон |
| `logo-vertical.svg` / `logo-vertical-on-dark.svg` (есть `.png`, у светлого ещё `.pdf`) | Вертикальный: знак + «ERA 365» + слоган «UNIFIED SAAS ECOSYSTEM» |
| `logo-mark.svg` (`.pdf`, `logo-mark-2048.png`) | Цветной знак на светлом, **только крупнее 48 px** |
| `logo-mark-on-dark.svg` | Цветной знак на тёмном, > 48 px |
| `logo-mark-white.svg` (`logo-mark-white-2048.png`) | Белый знак (одноцветный, тёмный/цветной фон) |
| `logo-mark-mono-navy.svg` | Моно `#13223A` на светлом |
| `logo-mark-mono-black.svg` | Моно чёрный (печать) |
| `logo-mark-small.svg` | Упрощённый знак **для 16–32 px** (до 48 px). Favicon и мелкие UI-иконки. **Запрещено** ставить полный `logo-mark.svg` в этом размере — орбиты слипаются |
| `favicon.ico`, `favicon.svg`, `favicon-32.png`, `favicon-64.png` | Favicon сайта |
| `icon.svg`, `icon-1024.png` | Иконка приложения 1024, скруглённый квадрат, знак на белом — PWA / apple-icon |
| `og-default.png` | **1200×630, черновик** на проверку Чингизу. Фон `#0F1B2D` (NAVYBG Вики, RGB 15,27,45; близко к `#0F1B33`), горизонтальный `logo-on-dark` + слоган «UNIFIED SAAS ECOSYSTEM» (Montserrat Medium 500, трекинг 0,06 em, цвет `#C7D2E0`) |
| `og-default.svg` | Векторный исходник того же черновика |

**Что сделать (файлы уже есть — ветка «нет файлов» не нужна):**

1. Скопировать в `apps/web/public/brand/` (создать `public/brand`) **весь канон** из таблицы, кроме `source/` и PDF (PDF на сайт не класть). Сохранить те же имена.
2. Иконки приложения: `logo-mark-small.svg` или `favicon.svg` → `apps/web/app/icon.svg` (мелкий размер). `favicon.ico` → `apps/web/public/favicon.ico` (или `app/favicon.ico`). `icon-1024.png` / `icon.svg` — для `apple-icon` / PWA `manifest` (512/180 можно уменьшить из `icon-1024.png`, только если в проекте уже есть `sharp`; иначе пропусти и отметь в отчёте).
3. `system_config`: `site.seo.organization.logoUrl` = абсолютный URL `/brand/logo.svg` (от `siteUrl`); `site.seo.defaultOgImageUrl` = `/brand/og-default.png`. В JSON-LD `Organization.logo` — `logo.svg` (светлая версия — стандарт Schema.org). `og:image` — `og-default.png`.
4. Шапка и светлый футер сайта (фон `#F7F9FA`): `logo.svg` вместо текстового «ERA 365», если влезает по высоте шапки (иначе спросить в отчёте). Если появится тёмный блок — только `logo-on-dark.svg`. `alt="ERA 365"`.
5. **Не перерисовывать, не перекрашивать, не генерировать** новые логотипы и OG (`opengraph-image.tsx` не делать). `og-default.png` — draft: использовать как дефолт, пока Чингиз не даст другую картинку; в отчёте пометить «OG — черновик, ждём ОК».
6. OG на уровне страницы: `seo.ogImageUrl` профиля, иначе `site.seo.defaultOgImageUrl`.

### 4.7 API и админка
- `/api/public/site-catalog`: отдать новые поля (с учётом `contentStatus`), локализованные; `cacheVersion` увеличивать при изменении.
- Новый `/api/public/site-page-meta?page=&locale=` или включить мету в каталог.
- Админка (там же, где редактируются public profiles): поля из §4.1–4.4 с вкладками az/ru/en, переключатель `draft/approved`, предпросмотр подписи цены.

---

## 5. Страница продукта — новый чистый шаблон

Порядок секций (desktop и mobile одинаковый, без карты):

1. **Хлебные крошки** ERA 365 / Продукты / {Имя} (+ `BreadcrumbList`).
2. **Hero**: H1 = имя продукта; под ним `summary` (1–2 предложения, факт: что это и для кого); бейдж «Пилот», если `maturity=pilot`; **подписанная цена**: «Доступ — 29 AZN/мес · 5 номеров включено, далее 4 AZN за номер» (из pricing); кнопки «3 месяца бесплатно» и «Рассчитать для себя» (→ `/{loc}/calculator?mode=build&product={slug}`). Справа вместо карты — короткий список «Что делает» (`features`, 3–5 пунктов с иконками-галочками).
3. **«Для кого»** — `audience`, одной строкой/чипами + ссылки на отрасли, где продукт есть в `SiteIndustryItem`.
4. **«Из чего складывается цена»** — три платы, как в v3.1: ERA Core 29 · Доступ к продукту · (для Hotel — Ядро PMS отдельно). Под ними одна строка: «Сегодня 0 AZN, 3 месяца бесплатно. Годовая оплата −20%».
5. **Модули** — сетка плашек по спецификации §5.1, группы из `groupKey`/`groupNames` (убрать `HOTEL_MODULE_GROUPS`); первая группа раскрыта.
6. **Пример расчёта** — только если для продукта есть пресет в `industryPresets` (`isDefault`); строки сметы из `quoteMonthly`, все подписи локализованы (без хардкода «Номера сверх лимита»).
7. **Интеграции** — карточки соседей по `edges`, **уникально по продукту** (несколько рёбер к одному соседу объединить в одну карточку, подписи через «·», статус — лучший из live > partial > planned). Ссылка «Перейти к продукту».
8. **FAQ продукта** — только `faq` этого продукта из БД (+ `FAQPage`). Пусто — секции нет. Общий FAQ главной не подставлять.
9. **Финальный CTA** — одна полоса: «3 месяца бесплатно» + «Демо».

Убрать: `<ArchitectureMap>` (оба вызова), «Соседи на схеме», `ProductSectionFaq`, `benefitsForProduct` с фолбэком, строку «Режим «Собрать самому»» под кнопкой.

### 5.1 Плашка модуля — спецификация
```
┌───────────────────────────────────────────────┐
│ Электронная карта (EMR)          39 AZN/мес   │  ← имя (локализованное) · цена с единицей, справа
│ Протоколы визита и электронная карта пациента │  ← descriptions[locale], 1 строка, max 110 симв., clamp 2 строки на mobile
│ 5 кабинетов включено, далее 19 AZN · Пилот    │  ← priceNote + бейджи (Пилот / Расширенный)
└───────────────────────────────────────────────┘
```
Подпись цены по `priceModel` (единицы локализуются, AZN всегда рядом с числом, никогда голая цифра):
| priceModel | ru | az | en |
|---|---|---|---|
| fixed / gate | `39 AZN/мес` | `39 AZN/ay` | `39 AZN/mo` |
| capacity | `39 AZN/мес` + priceNote | | |
| per_person | `2 AZN за сотрудника/мес` | `hər işçi 2 AZN/ay` | `2 AZN per employee/mo` |
| per_unit | `19 AZN/мес за {unit}` | | |
| take_rate | `1,5% от оборота` | `Dövriyyənin 1,5%-i` | `1.5% of turnover` |
| usage | `по факту` | `istifadəyə görə` | `pay per use` |
| one_shot | `19 AZN разово` | `19 AZN birdəfəlik` | `19 AZN one-off` |
| included | `без доплаты` | `əlavə ödənişsiz` | `no extra charge` |
Цена `0` без `priceModel`, объясняющего ноль, — ошибка: такую плашку не рендерить и записать в лог/отчёт.
`isPremium` → бейдж «Расширенный» (как в v3.1), не текстом «Premium plug-in».
Нет описания (`draft` или пусто) → строка описания не выводится вовсе (без «скоро появится»).
Десятичные: ru/az — запятая (`113,40`), en — точка.

### 5.2 Мобилка
Одна колонка; плашка: имя и цена в одной строке, если не влезает — цена переносится под имя, выравнивание влево; тап-зона ≥ 44 px; группы модулей — аккордеоны.

---

## 6. Страница отрасли — шаблон с контентом

1. Крошки ERA 365 / Отрасли / {Группа} / {Имя} (+ `BreadcrumbList`).
2. **Hero**: H1 «{Имя отрасли}» (без префикса «ERA 365 —»), `summary`/`descriptions`, бейдж «Пилот» по правилу v3.1, кнопки «Подобрать под мой бизнес» (`/{loc}/calculator?mode=pick&industry={slug}`) и «Демо».
3. **«Что мешает сегодня»** — 3 карточки из `pains`.
4. **«Как это решает ERA 365»** — 3 карточки из `solutions`, у каждой — ссылка на продукт.
5. **«Продукты и модули для {отрасли}»** — из `SiteIndustryItem`: роль C (основа) крупно, I/O — компактно; для каждого: имя, `summary` продукта (1 строка), подписанная цена доступа; для `moduleKey` — плашка модуля по §5.1.
6. **«Типы бизнеса»** — чипы из `industryPresets` этой отрасли (для всех отраслей, где они есть, не только hotels): имя, `descriptions`, чип статуса; «Работает/Пилот» → калькулятор с этим пресетом, «Скоро» → серый чип без ссылки в калькулятор (клик → `/{loc}/demo?industry=…&type=…`); масштаб (`scalePresets`) — вторичными чипами.
7. **Пример расчёта** для пресета по умолчанию (как §5 п.6).
8. **FAQ отрасли** (`faq`) + `FAQPage`.
9. **Компактная схема связей** — допустима только здесь, одна, ниже середины страницы, свёрнутая по умолчанию («Показать на схеме»). Не в hero.
10. CTA-полоса. Для отрасли «Скоро» вместо п. 5–7: блок «Что можно уже сейчас» (`servedNow` + ссылки на продукты) и форма-заявка; без цены и калькулятора.
11. Блок «Похожие отрасли» — 3 ссылки из той же группы.
Убрать: `stubNote`, тернарники с текстом, `#7F8C8D`.

---

## 6A. Таксономия отраслей: 7 групп → 20 отраслей → 37 типов бизнеса

Таксономия и статусы **утверждены 2026-12-02** Чингизом — реализовать как есть, не предлагать другую нарезку. Полное описание, таблица «было → стало» и источники по каждой отрасли — `era-site-industry-taxonomy.md`; машинная версия — раздел `taxonomy` в `era-site-v4-content-seed-draft.json`. Здесь — то, что нужно реализовать.

**Причина:** сейчас 12 плоских отраслей, список выглядит неполным (нет производства, торговых/сервисных компаний, лабораторий, недвижимости; «Лизинг и БОКТ» склеены; нет честного «скоро»; нет группировки и типов бизнеса).

**Группы (порядок):** 1 Гостеприимство и питание · 2 Здоровье и wellness · 3 Торговля и дистрибуция · 4 Транспорт и авто · 5 Строительство и недвижимость · 6 Финансы и кредит · 7 Бизнес, производство и услуги.

| Группа | Отрасли (slug · статус) |
|---|---|
| Гостеприимство | `hotels` Работает · `restaurants` Работает |
| Здоровье | `sanatoriums` Пилот (+ в «Гостеприимство») · `clinics` Пилот · `laboratories` Пилот (новая) · `hospitals` Пилот |
| Торговля | `retail` Пилот · `wholesale` Работает |
| Транспорт и авто | `logistics` Работает · `auto-service` Работает |
| Строительство и недвижимость | `construction` Пилот · `real-estate` Скоро (новая) |
| Финансы и кредит | `banks` Пилот · `leasing` Пилот (из `leasing-nbco`) · `nbco-mfi` Пилот (из `leasing-nbco`) |
| Бизнес и услуги | `manufacturing` Пилот (новая) · `business-services` Работает (новая) · `public-sector` Скоро · `beauty-fitness` Скоро · `education` Скоро |

**Типы бизнеса (пресеты, 37 шт.)** — полный список в `taxonomy.industries[].presets`. «Скоро»: хостел, SPA/wellness, стоматология, полная больница (HIS), аптека, онлайн-продавец, курьерская доставка, ломбард, кредитный союз.

**Правила статуса:**
- Статусы — существующий enum `SiteCatalogMaturity`: `prod` → «Работает», `pilot` → «Пилот», `in_development` → «Скоро». Новый enum не заводить.
- Статус отрасли = худший из продуктов/модулей роли C, если не задан `maturityOverride`; без основных продуктов (производство, госорганизации, красота, образование, недвижимость) `maturityOverride` обязателен.
- «Скоро»: страница с `servedNow` («что можно уже сейчас»), без кнопки калькулятора, CTA «Нужна эта отрасль» → `/{loc}/demo?industry={slug}`; `noindex`; не в sitemap; в `llms.txt` — отдельный раздел «In development».
- Статусы в таблице выше и в `era-site-industry-taxonomy.md` **утверждены 2026-12-02** — не менять и не выносить в отчёт как открытый вопрос.
- Банковские модули `banking_markets`, `banking_pension`, `banking_psa` **остаются в прайсе и на сайте** (решение Чингиза), с `maturity = in_development` и пометкой «в разработке»; в пакете Banking Universal они остаются.

**БД (в той же миграции `site_content_v4`, только create/add):**
```
model SiteIndustryGroup {
  slug        String   @id
  names       Json     @default("{}")      // {az,ru,en}
  descriptions Json    @default("{}")
  sortOrder   Int      @default(0) @map("sort_order")
  visibility  SiteCatalogVisibility @default(VISIBLE)
  industries  SiteIndustry[]
  @@map("site_industry_groups")
}
// SiteIndustry: + groupSlug String? (FK -> site_industry_groups.slug), alsoGroupSlugs Json @default("[]"),
//   servedNow Json @default("{}"), slugAliases Json @default("[]")
// SiteIndustryPreset: + maturity SiteCatalogMaturity?  (null = наследует отрасль)
```
- Публичный API `site-catalog`: `industryGroups[]` (slug, names, sortOrder), у отрасли — `groupSlug`, `alsoGroupSlugs`, `maturity`, `servedNow`, пресеты со `maturity`. Старые поля не убирать (клиенты и кэш).
- Сид — fill-if-empty из раздела `taxonomy`; `leasing-nbco` не удалять: `visibility=HIDDEN`, `slugAliases` у `leasing` и `nbco-mfi`; роут `/industries/leasing-nbco` → 301 на `/industries/nbco-mfi`. Остальные 11 slug сохраняются.
- `SiteIndustryItem` для новых отраслей заполнить по таблице отрасли в `era-site-industry-taxonomy.md` §5.

---

## 7. Калькулятор — полный список исправлений с приёмкой

Цель: **один** калькулятор `/{loc}/calculator` с двумя режимами (Подобрать / Собрать) и раскрываемыми «Лимиты и метры» (из старого `/calc`). Старый `/calc` → 308 на `/{cookie-locale или az}/calculator?mode=build` с сохранением `q`; `/{loc}/calc` → `/{loc}/calculator` (язык не теряется).

| # | Исправление | Приёмка |
|---|---|---|
| K1 | Удалить устаревшие `.js` (§3) | Нет ошибок в консоли на всех 3 локалях, в обоих режимах, с любым `preset`/`industry` из БД |
| K2 | Режим «Подобрать»: шаги Отрасль → Тип (пресеты из `industryPresets`) → Масштаб (`scalePresets`) → Потребности (доп. модули) | Для каждой из 16 отраслей «Работает/Пилот» шаг 1 работает (4 «Скоро» — без калькулятора, ведут на заявку); для отраслей без пресета — переход сразу в «Собрать» с выбранным продуктом |
| K3 | Пресет «Городской отель» + 20 номеров | После триала **231,40 AZN/мес**, сегодня 0; строки: ERA Core 29 · Доступ Hotel PMS 29 · номера сверх 5: 15 × 4 = 60 · пакет/модули по канону |
| K4 | Режим «Собрать»: все продукты (13, включая Workforce и Data HUB) + платформенные модули (уведомления, хранилище, запись, кабинет, домен, лояльность, доставка, платежи, выезд) | Набор совпадает со старым `/calc`; суммы для сценариев из §2.4 п.16 совпадают до копейки |
| K5 | Пакеты (City / Resort / Sanatorium, Core-пакеты HR&IFRS, Cash&warehouse, Trade&ops, Banking) | Выбор пакета заменяет сумму входящих модулей скидкой; модуль не считается дважды; ворота не входят в пакет |
| K6 | Взаимоисключения (доставка F&B ↔ платформенная, промо Retail ↔ лояльность, Data HUB один из трёх, Workforce один тариф) | При выборе второго первый снимается, показывается понятная фраза без ключей |
| K7 | Ёмкость: номера, кассы, посты, ТС, объекты, склады, места CRM, филиалы; кабинеты/койки Clinic на модулях | Поле ёмкости с подписью единицы на языке страницы; «5 включено, далее 4 AZN за номер»; кабинеты > 5 без EMR/санатория — предупреждение |
| K8 | Workforce: число активных сотрудников × 2/4/6 | Строка «Workforce Professional: 12 × 4 = 48 AZN» |
| K9 | Метры (документы, OCR, хранилище, WhatsApp, SMS, эквайринг 1,5%) — свёрнутый блок «Лимиты и расход» | Отдельная строка «Расход (оценка)», не смешивается с подпиской |
| K10 | Годовая оплата −20% (только recurring) | City 171,40 → 137,12; **каждая строка** сметы показывает цену со скидкой или скидка выводится отдельной строкой «Годовая скидка −34,28»; итог = сумма строк |
| K11 | Ссылка «Скопировать» (`?q=`) | Открытие ссылки в новой вкладке восстанавливает ту же смету, язык и режим; старые ссылки `/calc?q=` работают |
| K12 | Все подписи из локали; имена/описания модулей из БД | На /ru и /az нет английских имён модулей (кроме брендов: Hotel PMS, Clinic, Channel Manager, Data HUB, Workforce…) |
| K13 | Убрать публичные служебные строки: «PDF и письмо — позже», «XOR», ключи `platform_*`, «Kommersiya ABS deyil», «Тот же расчёт, что и в экспертном калькуляторе» | Поиск по HTML не находит `_` в видимом тексте, «XOR», «SKU» |
| K14 | Строка доступа без мусора | Вместо «29 AZN · · 29 AZN/мес · приложение и 5 включено» → «Доступ Hotel PMS — 29 AZN/мес · 5 номеров включено, далее 4 AZN за номер» |
| K15 | «Получить предложение» | Ведёт на `/{loc}/demo` (или contact) с префиллом сметы (`q`) — или убрать кнопку |
| K16 | Пояснение «1-го числа» | Фраза про закрытие периода 1-го числа по Баку остаётся только как сноска; в формулу не входит |
| K17 | Мобилка | Смета — липкая нижняя панель «Сегодня 0 · после триала X» с раскрытием; нет горизонтального скролла на 360/390 |
| K18 | Аналитика | События `calc_mode_change`, `calc_step`, `calc_preset`, `calc_copy_link`, `calc_cta_trial` уходят (как в v3.1 §15) |
| K19 | Тест | Юнит-тест `quoteMonthly` на сценарии K3, K4, K10 (`--maxWorkers=2`) |

---

## 8. SEO и AI-поиск (GEO/AEO)

Все тексты meta/FAQ/summary — из БД (§4). В коде только сборка тегов.

### 8.1 Meta по страницам и локалям
- `generateMetadata` на **каждой** публичной странице: главная, индексы продуктов/отраслей, продукт, отрасль, pricing, calculator, contact, demo, help, partners, status, terms, privacy.
- Источник: продукт/отрасль — `seo.title/description` профиля, фолбэк `summary`; статичные — `SitePageMeta`. Если пусто — **не** выводить заглушку «описание появится позже»; фолбэк — общий description страницы-индекса.
- Title ≤ 60 символов, формат «{Сущность} — {суть} | ERA 365»; description 120–155 символов, уникальный для каждой страницы и локали.
- `/{loc}/calculator`: свой title/description, **canonical на себя** (сейчас ведёт на главную).
- `/calc` (пока жив до редиректа) и служебные (`/login`, `/register-org`, `/workspace`) — `noindex`.

### 8.2 Canonical и hreflang
Сохранить текущую схему (canonical на себя; hreflang az/ru/en + x-default → az) на всех локалевых страницах, включая calculator. Параметры (`?mode=`, `?q=`, `?preset=`) в canonical не попадают.

### 8.3 sitemap.xml и robots.txt
- sitemap: только 200-страницы с canonical на себя; `<lastmod>` из `updatedAt` профиля/прайса; убрать `/calc`; hreflang-альтернативы оставить. Страницы с `noindex` — не включать.
- robots: генерировать из `site.seo.aiCrawlers`: общий блок `User-agent: *` как сейчас + явные блоки `User-agent: GPTBot` / `OAI-SearchBot` / `ChatGPT-User` / `ClaudeBot` / `Claude-User` / `PerplexityBot` / `Google-Extended` / `Applebot-Extended` / `CCBot` с `Allow: /` и теми же `Disallow` для служебных путей. Причин блокировать AI-ботов нет: публичный маркетинговый сайт, цель — попадать в ответы ассистентов. Строку `Host:` можно оставить.

### 8.4 OG / Twitter
- `og:title`, `og:description`, `og:url`, `og:locale` (az_AZ / ru_RU / en_US) + `og:locale:alternate`, `og:type=website`, `og:site_name=ERA 365`, **`og:image` 1200×630** (из `seo.ogImageUrl` → `site.seo.defaultOgImageUrl`; ассеты из `docs/brand/` — §4B; **сам не генерировать**).
- `twitter:card=summary_large_image`.
- Иконки: по §4B — `docs/brand/logo-mark-small.svg` или `favicon.svg` → `app/icon.svg`, `favicon.ico` → `/favicon.ico` (200). Полный `logo-mark.svg` для favicon не использовать. `manifest.webmanifest` — из `icon-1024.png`.

### 8.5 JSON-LD
- Главная: `Organization` (из `site.seo.organization`; `logo`/`sameAs` только если заполнены) + `WebSite` (`inLanguage`).
- Продукт: `SoftwareApplication` — `name`, `description` (= summary), `applicationCategory: BusinessApplication`, `operatingSystem: Web`, `inLanguage`, `offers`: `Offer` с `price` (цена доступа из pricing), `priceCurrency: AZN`, `priceSpecification` `UnitPriceSpecification` `unitText: MONTH`; при пилоте — без выдуманных рейтингов. Плюс `BreadcrumbList`, плюс `FAQPage`, если есть `faq`.
- Отрасль: вместо `Product` — `WebPage` (или `CollectionPage`) с `about` и `hasPart`/`mentions` → продукты (`SoftwareApplication` по ссылке `@id`), `BreadcrumbList`, `FAQPage`.
- Pricing: `OfferCatalog` по продуктам (цены доступа), `BreadcrumbList`.
- Help: `FAQPage`.
- Никаких `aggregateRating`/`review` — данных нет.
- Валидировать: каждый JSON-LD парсится, `@id` уникальны, на странице без FAQ нет `FAQPage`.

### 8.6 Заголовки и SSR
- Ровно один `<h1>` на странице (на `/help` сейчас нет). Иерархия h2 → h3 без пропусков.
- Весь контент (summary, features, модули с описаниями, pains/solutions, FAQ — **вопрос и ответ целиком**) — в серверном HTML. Аккордеоны — `<details>` или скрытые через CSS, но текст в HTML (не догружать по клику). Проверка: `curl` страницы содержит текст ответа FAQ и описания модулей.
- Отрасль после v4 — ≥ 400 слов в SSR-HTML.

### 8.7 Производительность (Core Web Vitals)
- Главная: убрать `Cache-Control: no-store` для публичных страниц — ISR (`revalidate`) как в v3.1 §15; персональное (cookie-язык) не должно запрещать кэш локалевых URL.
- CLS главной < 0,1 (сейчас 0,159): зарезервировать высоту карты/героя, шрифты с `font-display: swap` и `size-adjust`.
- JS: карта (`ArchitectureMap`) — `dynamic(() => import(...), { ssr: false })` только там, где она осталась; на продукте её больше нет. Цель — минус 100+ КБ JS на продукт/отрасль.
- Картинки (OG, иконки) — `next/image`, явные `width/height`, `alt`.
- Цели: LCP < 2,5 с, CLS < 0,1, INP < 200 мс на мобильном.

### 8.8 Внутренние ссылки и 404
- Продукт ↔ отрасли (взаимные ссылки), продукт → соседи, отрасль → продукты/модули, тарифы → продукты, все — локалевые URL.
- В футере — ссылки на все продукты и отрасли текущей локали.
- Кастомная `not-found.tsx` в локали: H1, поиск по продуктам/отраслям, ссылки на главную и калькулятор; код 404; `noindex`.
- Проверка: краулер по сайту (sitemap + ссылки) — 0 ссылок на 4xx/5xx, 0 цепочек редиректов длиннее 1.

### 8.9 AI-оптимизация (llms.txt и фактические блоки)
- `/llms.txt` (route handler, `text/plain; charset=utf-8`, кэш 1 час): по стандарту llmstxt.org — `# ERA 365`, `> {site.llms.intro.en}`, затем разделы `## Products`, `## Industries`, `## Pricing`, `## Docs` со строками `- [Имя](абсолютный URL): summary` из БД. Плюс те же списки для ru/az (`/ru/llms.txt`, `/az/llms.txt` или разделы в одном файле).
- `/llms-full.txt`: полный текст — для каждого продукта: имя, summary, «что делает», для кого, цена доступа (подписанная), модули «имя — описание — цена», интеграции, FAQ; для каждой отрасли: summary, боли, решения, продукты, пресеты; правила цены (ERA Core 29, триал 3 месяца, годовая −20%, ёмкость). Генерируется из БД и pricing API, только `approved`-контент.
- **Фактический блок** на продукте и отрасли: первый абзац после H1 — самодостаточное утверждение «{Имя} — {что это} от ERA 365 для {кого}. Стоит {цена} в месяц, первые 3 месяца бесплатно.» Без маркетинговых метафор, с числами из API.
- FAQ — вопрос как пользователь его спросит, ответ 1–3 предложения простым текстом, первое предложение отвечает прямо.
- Единое имя сущности: **ERA 365** (с пробелом) везде — title, JSON-LD `name`, og:site_name, тексты. Не «ERA365», «Era 365», «ERA Orchestrator». Продукты — как в каталоге (Hotel PMS, Clinic, F&B POS, Retail POS, Auto Service, Logistics, Wholesale, CRM, Construction, Bank CBS, Data HUB, Workforce, ERA Core).

---

## 9. Остальной сайт (пройти и поправить)

- Шапка/меню: все «Калькулятор» → `/{loc}/calculator` (футер сейчас ведёт на `/calc`).
- `/{loc}/help`: H1, вопросы из `SitePageMeta.faq`, убрать «Control plane экосистемы ERA…» из description.
- `/{loc}/pricing` (≈ 10 000 px на desktop, 18 800 на mobile): подписи модулей и описания — из БД (те же, что на продукте); убрать дубли с продуктовыми страницами по смыслу, оставить таблицу цен + ссылки «Подробнее о продукте».
- Индексы `/satellites` и `/industries`: карточки с `summary` и подписанной ценой доступа.
- Вторичный цвет везде `#5A6A75` (grep `#7F8C8D` в `apps/web` — 0 вхождений на публичных страницах).
- Тексты-заглушки «скоро», «следующем этапе», «позже» — 0 в публичном HTML.

---

## 9A. Меню «Отрасли» и индекс `/industries` (под таксономию §6A)

**Мегаменю «Отрасли»** (desktop): панель из двух колонок. Слева — 7 групп (кнопки, активная подсвечена; по hover/focus/click). Справа — отрасли выбранной группы: имя, чип статуса («Пилот» тихий, «Скоро» серый), одна строка `descriptions`; ниже — «Все отрасли →». В правой/нижней части — превью набора продуктов отрасли (как сейчас `IndustryBundle`) и CTA «Подобрать под мой бизнес». «Скоро» — серым в конце группы, без превью набора. Отрасль из `alsoGroupSlugs` показывать в обеих группах, ссылка одна. Клавиатура: стрелки между группами и отраслями, Esc закрывает; a11y как в v3.1 §14.
**Мобильное:** аккордеон по группам, внутри — отрасли; «Скоро» последними.
**Источник данных:** `catalog.industryGroups` + `catalog.industries` (никакого хардкода групп и порядка в TSX).

**Индекс `/{loc}/industries`:**
1. H1, одна фраза-подзаголовок (из `SitePageMeta`/БД), фильтр-чипы «Все · Работает · Пилот» (по умолчанию «Все»; «Скоро» показывается всегда внизу).
2. Якорная навигация по группам (липкая на desktop, горизонтальный скролл на mobile).
3. Для каждой группы: H2, сетка карточек отраслей: имя, чип статуса, `summary`, иконки основных продуктов, подписанная цена доступа «от 29 AZN/мес» (из pricing; нет — без цены), 2–3 чипа типов бизнеса, ссылка.
4. Полоса «Скоро» (отрасли и типы бизнеса со статусом `in_development`) — компактно, серым.
5. Финальный CTA «Нужной отрасли нет в списке? Расскажите о бизнесе» → `/{loc}/demo`.
6. SSR всё содержимое; `ItemList` JSON-LD по отраслям; один H1.
Убрать: плоский список из 12 карточек, `#7F8C8D`.
**Футер:** блок «Отрасли» — группы и отрасли «Работает/Пилот»; «Скоро» не показывать.
**Sitemap/llms.txt:** отрасли «Работает/Пилот» — в sitemap и основном списке; «Скоро» — нет (llms — отдельный раздел).

---

## 10. UAT — создать `era-orchestrator/doc/UAT-SITE-V4.md`

Формат — как `doc/UAT-SMOKE-PLATFORM.md`: таблица «№ / Шаг / Ожидаемо / Факт / OK». Минимальный состав:

**A. Калькулятор**
A1 `/az|ru|en/calculator` открываются, консоль чистая. A2 Пресет «Городской отель», 20 номеров → 231,40, сегодня 0. A3 Сценарии старого `/calc` (29 / 171,40 / 255,20 / 424,48 / 97 / 29 / 58) совпадают. A4 Годовая: 171,40 → 137,12, строки согласованы с итогом. A5 Workforce 12 × 4 = 48. A6 Взаимоисключения снимают друг друга. A7 Кабинеты > 5 без EMR → предупреждение. A8 «Скопировать ссылку» восстанавливает смету в новой вкладке. A9 `/calc?q=…` и `/ru/calc` редиректят с сохранением сметы и языка. A10 Нет «XOR», `platform_`, «PDF — позже» в тексте. A11 Мобилка 390: липкая смета, без горизонтального скролла.

**B. Продукт** (Clinic, Hotel PMS, Workforce, Data HUB на 3 локалях)
B1 Нет карты, нет «Соседи на схеме», нет общего FAQ. B2 Hero: summary, подписанная цена доступа. B3 Каждая плашка: локализованное имя, описание, цена с единицей; нет голых чисел и «0» без пояснения. B4 Workforce показывает 2/4/6 за сотрудника. B5 Интеграции без дублей соседей. B6 FAQ — про этот продукт, ответы видны в `curl`. B7 Подписи сметы локализованы.

**C. Отрасль** (retail, hotels, sanatoriums, banks на 3 локалях)
C1 Есть описание, 3 боли, 3 решения, продукты/модули с ценами, типы бизнеса (если есть пресеты). C2 Нет `stubNote`. C3 Карта только свёрнутая ниже середины. C4 ≥ 400 слов в SSR-HTML.

**G. Таксономия и меню отраслей**
G1 Мегаменю: 7 групп, у каждой отрасли; «Скоро» серые; санатории видны в двух группах, ссылка одна. G2 `/industries`: группы с H2, 20 отраслей, нет плоского списка. G3 Страница «Скоро» (`education`): есть «Что можно уже сейчас», нет калькулятора и цены, `noindex`, нет в sitemap. G4 `/industries/leasing-nbco` → 301 `/industries/nbco-mfi`; `leasing` и `nbco-mfi` открываются. G5 Для каждой из 20 отраслей: описание, статус-чип, продукты; для отраслей с пресетами — типы бизнеса; «Скоро» пресеты не ведут в калькулятор. G6 `banking_markets/pension/psa` видны на странице Bank CBS и в калькуляторе с пометкой «в разработке». G7 Мобильное меню-аккордеон по группам.

**H. Контент из ADR и бренд**
H1 `doc/SITE-CONTENT-V4-SOURCES.md` существует; у каждого элемента ≥ 1 источник или пометка `unsourced`. H2 В админке виден `contentSources`. H3 Нет внутренних ключей и жаргона в публичных текстах. H4 В `apps/web/public/brand/` лежат канонические файлы из §4B (logo.svg, logo-on-dark.svg, logo-mark-small.svg, favicon.ico, og-default.png и остальные по таблице); шапка на светлом фоне использует `logo.svg`; favicon — `logo-mark-small`/`favicon.*`, не полный знак; `og:image` и Organization.logo выводятся; ничего не сгенерировано заново.

**D. БД и контент**
D1 Миграция `site_content_v4` — только ADD/CREATE. D2 Сид повторно — 0 изменений. D3 Правка в админке не перетирается сидом. D4 `draft` не виден на сайте, `approved` — виден. D5 В TSX нет маркетинговых тернарников по локали.

**E. SEO / AI**
E1 Уникальные title/description на каждой странице × локали (скрипт сверки). E2 canonical на себя на calculator. E3 hreflang az/ru/en/x-default везде. E4 sitemap: lastmod есть, `/calc` нет, все URL 200. E5 robots с явными AI-ботами. E6 og:image 1200×630 на всех страницах, favicon 200. E7 JSON-LD валиден: Organization+WebSite (главная), SoftwareApplication с offers + BreadcrumbList + FAQPage (продукт), WebPage + BreadcrumbList + FAQPage (отрасль), FAQPage (help). E8 Один H1 на каждой странице. E9 `/llms.txt` и `/llms-full.txt` 200, содержат все 13 продуктов и 20 отраслей (в т.ч. «Скоро» отдельным разделом) с ценами из API. E10 Везде «ERA 365». E11 Кастомная 404 с кодом 404. E12 Мобильный CLS главной < 0,1, публичные страницы кэшируются (нет `no-store`).

**F. Регресс**
F1 Главная, мегаменю, тарифы, контакты, демо-форма работают. F2 `/api/public/site-catalog` и `/api/public/pricing` отвечают, старые поля на месте. F3 `api.era-365.online/v1/public/*` работает.

---

## 11. Порядок работ и Definition of Done

1. §3 — фикс калькулятора (отдельным логическим блоком, чтобы Чингиз мог выкатить срочно).
2. §4 — миграция `site_content_v4` (create-only, включая §6A: группы, поля отраслей/пресетов, `contentSources`) + API + админка.
2a. **§4A — собрать контент из ADR/доков** в `site-content-v4.json` + `doc/SITE-CONTENT-V4-SOURCES.md`; затем сид (§4.6) и таксономия (§6A).
2b. §4B — разложить канонические файлы из `docs/brand/` в `public/brand` и подключить (OG — черновик, не перерисовывать).
3. §5 — продукт; §6 — отрасль; §6A/§9A — таксономия, меню, индекс.
4. §7 — калькулятор K2–K19.
5. §8 — SEO/AI; §9 — остальной сайт.
6. §10 — `doc/UAT-SITE-V4.md`, прогнать сам то, что можно без деплоя (локально), отметить «Факт».

DoD каждого шага: typecheck и lint `apps/web` и `packages/database` зелёные; точечные тесты (≤ 2 воркера) зелёные; нет новых ключей в `.env`; нет хардкода контента; скриншоты 390 и 1440 для Clinic, Hotel PMS, отрасли retail, калькулятора — в отчёт.

## 12. Что не трогать
Как в v3.1 §17, плюс: формулу `quoteMonthly` менять только для K10 (отображение скидки по строкам), канон цен (`pricing-catalog-canon.ts`) — не менять цены; ворота/пакеты — как есть; домены и API-пути — как есть.

## 13. Что даёт Чингиз
- Проверка и `approved` контента после отчёта `doc/SITE-CONTENT-V4-SOURCES.md` (особенно `unsourced`, боли/решения новых отраслей, описания Workforce, `hotel_setup_advanced`, `retail_presets_pack`, `crm_selections`, `crm_warranty`, банк).
- Таксономия отраслей (`era-site-industry-taxonomy.md`, 7 групп / 20 отраслей / 37 типов и статусы) **утверждена 2026-12-02** — реализовать как есть. «Работает» на витрине по-прежнему не равно ga в `editions`.
- Бренд-ассеты уже в `docs/brand/` (канон в README и §4B). Утвердить черновик `og-default.png` (1200×630, фон `#0F1B2D`). Ссылки `sameAs` (соцсети) — позже. Cursor ничего не генерирует и не перерисовывает.
- Банковские модули `banking_markets`, `banking_pension`, `banking_psa` **остаются в прайсе и на сайте** (решено), помечены «в разработке».

---

В конце работы — отчёт: что сделано по шагам §3–§10, список миграций и сидов, удалённые `.js`-файлы, что осталось заполнить/утвердить в админке, затем гейты: typecheck, lint, тесты (≤ 2 воркера), чек-лист `doc/UAT-SITE-V4.md` с отметками. Не коммить.
