#!/usr/bin/env node
/**
 * Build prisma/data/site-pseo-wave1.json — first-wave pSEO pages.
 * Unique facts per entity; competitor prices only when marked public.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { localizeMatrixCell } from "./site-pseo-matrix-i18n.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outFile = path.join(root, "packages/database/prisma/data/site-pseo-wave1.json");

const LOCALES = ["az", "ru", "en"];
const SEED_VERSION = "wave1-2026-12-21f";

const PRICE_ON_REQUEST = {
  az: "Rəsmi saytda ictimai qiymət yoxdur / sorğu ilə",
  ru: "Публичная цена на официальном сайте не указана / по запросу",
  en: "Not publicly disclosed / on request",
};

const copy = {
  az: {
    compareKicker: "Müqayisə",
    integKicker: "İnteqrasiya",
    useKicker: "Ssenari",
    eraPrice: "ERA 365 qiyməti AZN ilə kalkulyatorda və tarif səhifəsində göstərilir; 3 ay sınaq.",
    demo: "Demo sifariş et",
    calc: "Kalkulyatoru aç",
    matrixTitle: "Faktlara əsaslanan müqayisə",
    flowTitle: "Axın və spesifikasiya",
    workflowTitle: "İş axını",
    modulesTitle: "ERA 365 məhsulları",
    relatedTitle: "Əlaqəli səhifələr",
    faqTitle: "Suallar",
    localTitle: "Azərbaycan və MDB reallığı",
    localBody:
      "Bakı və Azərbaycan obyektləri e-kassa çeki, e-Qaimə və AZN uçotu ilə işləyir. ERA 365 bu tələbləri otel, klinika, F&B, pərakəndə və maliyyə kabinetində eyni təşkilat üçün bağlayır.",
  },
  ru: {
    compareKicker: "Сравнение",
    integKicker: "Интеграция",
    useKicker: "Сценарий",
    eraPrice: "Цена ERA 365 в AZN указана в калькуляторе и на странице тарифов; пробный период 3 месяца.",
    demo: "Запросить демо",
    calc: "Открыть калькулятор",
    matrixTitle: "Сравнение по проверяемым фактам",
    flowTitle: "Поток и спецификация",
    workflowTitle: "Рабочий процесс",
    modulesTitle: "Продукты ERA 365",
    relatedTitle: "Связанные страницы",
    faqTitle: "Вопросы",
    localTitle: "Реалии Азербайджана и СНГ",
    localBody:
      "Объекты в Баку и Азербайджане работают с чеком e-kassa, e-Qaimə и учётом в AZN. ERA 365 закрывает эти требования в одном кабинете отеля, клиники, F&B, розницы и финансов.",
  },
  en: {
    compareKicker: "Comparison",
    integKicker: "Integration",
    useKicker: "Use case",
    eraPrice: "ERA 365 pricing is listed in AZN on the calculator and pricing page, with a 3-month trial.",
    demo: "Request a demo",
    calc: "Open calculator",
    matrixTitle: "Fact-first comparison",
    flowTitle: "Flow and specification",
    workflowTitle: "Workflow",
    modulesTitle: "ERA 365 products",
    relatedTitle: "Related pages",
    faqTitle: "FAQ",
    localTitle: "Azerbaijan and CIS operating reality",
    localBody:
      "Properties in Baku and Azerbaijan issue e-kassa receipts, file e-Qaimə, and keep books in AZN. ERA 365 covers those requirements in the same hotel, clinic, F&B, retail, and finance cabinet.",
  },
};

/** @typedef {{ az: string, ru: string, en: string }} L */

function L(az, ru, en) {
  return { az, ru, en };
}

const compare = [
  {
    slug: "elektraweb",
    name: L("Elektraweb", "Elektraweb", "Elektraweb"),
    focus: L(
      "otel PMS və daxili Channel Manager",
      "гостиничный PMS и встроенный Channel Manager",
      "hotel PMS with a built-in channel manager",
    ),
    eraFit: L(
      "ERA Hotel PMS bron, folio, gecə auditi və klinika körpüsünü bir platformada saxlayır",
      "ERA Hotel PMS держит бронь, folio, ночной аудит и клинический мост на одной платформе",
      "ERA Hotel PMS keeps reservations, folio, night audit, and the clinic bridge on one platform",
    ),
    matrix: [
      ["Public product site", "elektraweb.com", "ERA Hotel PMS on era-365.online"],
      ["OTA path", "Built-in CM; Booking.com / Expedia often via ElektraSync", "Channex hub for live OTA (ADR hotel-channel-manager-pack)"],
      ["Clinic / sanatorium", "Hotel-first; medical modules vary by property", "Hotel + Clinic satellites share stay events"],
      ["Fiscal AZ", "Depends on local KKM setup", "Omnitech and other KKM via @era/fiscal kit"],
    ],
    modules: ["hotel", "clinic"],
    industries: ["hotels", "sanatoriums"],
    related: [
      { cluster: "integrations", slug: "booking-com" },
      { cluster: "use-cases", slug: "city-hotel-pms" },
    ],
  },
  {
    slug: "mews",
    name: L("Mews", "Mews", "Mews"),
    focus: L("bulud otel PMS", "облачный гостиничный PMS", "cloud hotel PMS"),
    eraFit: L(
      "ERA şəhər və kurort otelləri üçün folio, tarif və AZ fiskalını eyni kabinetdə verir",
      "ERA даёт folio, тарифы и фискализацию AZ в одном кабинете для городских и курортных отелей",
      "ERA puts folio, rates, and AZ fiscalization in one cabinet for city and resort hotels",
    ),
    matrix: [
      ["Public product site", "mews.com", "ERA Hotel PMS"],
      ["Market emphasis", "International cloud PMS", "AZ / CIS hotel + clinic + finance"],
      ["Currency of books", "Multi-currency (vendor docs)", "AZN ledger in Finance Core"],
      ["On-prem option", "Cloud SaaS", "SHARED / DEDICATED / ONPREM placement"],
    ],
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "compare", slug: "cloudbeds" },
      { cluster: "use-cases", slug: "resort-hotel-pms" },
    ],
  },
  {
    slug: "bitrix24",
    name: L("Bitrix24", "Bitrix24", "Bitrix24"),
    focus: L("CRM, tapşırıqlar və portal", "CRM, задачи и портал", "CRM, tasks, and intranet portal"),
    eraFit: L(
      "ERA CRM satış hunisini Finance və sənaye peykləri ilə bağlayır, ayrıca portal yığını tələb etmir",
      "ERA CRM связывает воронку с Finance и отраслевыми сателлитами без отдельного портального стека",
      "ERA CRM ties the pipeline to Finance and industry satellites without a separate portal stack",
    ),
    matrix: [
      ["Public product site", "bitrix24.com", "ERA CRM + Finance Core"],
      ["Core job", "CRM + collaboration suite", "CRM as a satellite next to industry ops"],
      ["Accounting", "Bitrix invoices; full AZ ledger is a separate stack", "Finance Core is the AZN ledger"],
      ["Industry ops", "Generic CRM objects", "Hotel, clinic, F&B, retail satellites"],
    ],
    modules: ["crm", "finance"],
    industries: ["business-services"],
    related: [
      { cluster: "compare", slug: "amocrm" },
      { cluster: "use-cases", slug: "hr-payroll" },
    ],
  },
  {
    slug: "1c",
    name: L("1C", "1С", "1C"),
    focus: L("mühasibat və ticarət konfiqurasiyaları", "бухгалтерия и торговые конфигурации", "accounting and trade configurations"),
    eraFit: L(
      "ERA Finance Core AZN uçotu, e-Qaimə və sənaye sənədlərini bir nəzarət müstəvisində saxlayır",
      "ERA Finance Core держит учёт в AZN, e-Qaimə и отраслевые документы на одной control plane",
      "ERA Finance Core keeps AZN books, e-Qaimə, and industry documents on one control plane",
    ),
    matrix: [
      ["Public product site", "1c.ru / local partners", "ERA Finance Core"],
      ["Typical deployment", "On-prem or hosted 1C", "SaaS with DEDICATED / ONPREM placement"],
      ["Industry front office", "Separate 1C verticals", "Hotel, clinic, F&B satellites post to Finance"],
      ["Export", "Native 1C formats", "Workforce ADR: external payroll and 1C export"],
    ],
    modules: ["finance"],
    industries: ["wholesale", "retail"],
    related: [
      { cluster: "integrations", slug: "1c-accounting" },
      { cluster: "use-cases", slug: "multi-branch-finance" },
    ],
  },
  {
    slug: "iiko",
    name: L("iiko", "iiko", "iiko"),
    focus: L("restoran POS və anbar", "ресторанный POS и склад", "restaurant POS and inventory"),
    eraFit: L(
      "ERA F&B POS zal, mətbəx, növbə və e-kassa faktını Finance ilə bağlayır",
      "ERA F&B POS связывает зал, кухню, смену и факт e-kassa с Finance",
      "ERA F&B POS links floor, kitchen, shift, and the e-kassa fact to Finance",
    ),
    matrix: [
      ["Public product site", "iiko.ru / iiko.az partners", "ERA F&B POS"],
      ["Hotel restaurant", "Often a separate iiko property", "Hotel folio can take F&B charges"],
      ["Fiscal AZ", "Local KKM integrations vary", "Omnitech via @era/fiscal"],
      ["Delivery aggregators", "Wolt/Bolt connectors exist in the market", "F&B ADR lists aggregator gap vs Clopos"],
    ],
    modules: ["fnb"],
    industries: ["restaurants"],
    related: [
      { cluster: "compare", slug: "r-keeper" },
      { cluster: "use-cases", slug: "restaurant-fnb-pos" },
    ],
  },
  {
    slug: "poster",
    name: L("Poster", "Poster", "Poster"),
    focus: L("kafe və restoran POS", "POS для кафе и ресторанов", "cafe and restaurant POS"),
    eraFit: L(
      "ERA Kafe və F&B eyni fiskal müqavilə ilə işləyir, menyu və növbə ayrıca POS adası deyil",
      "ERA Kafe и F&B работают по одному фискальному контракту; меню и смена не отдельный POS-остров",
      "ERA Kafe and F&B share one fiscal contract; menu and shift are not a separate POS island",
    ),
    matrix: [
      ["Public product site", "joinposter.com", "ERA F&B / Kafe"],
      ["Scope", "POS-first", "POS + Finance + optional hotel folio"],
      ["Staff login", "PIN / roles (vendor docs)", "Staff access card with PIN fallback"],
      ["AZ fiscal", "Depends on connected KKM", "Kit drivers; live Omnitech throws if no endpoint"],
    ],
    modules: ["fnb"],
    industries: ["restaurants"],
    related: [
      { cluster: "compare", slug: "iiko" },
      { cluster: "use-cases", slug: "cafe-fnb-pos" },
    ],
  },
  {
    slug: "medesk",
    name: L("Medesk", "Medesk", "Medesk"),
    focus: L("klinika MIS", "клиническая МИС", "clinic MIS"),
    eraFit: L(
      "ERA Clinic qəbul, prosedur, laboratoriya və hotel epizodunu MDM şəxsiyyəti ilə bağlayır",
      "ERA Clinic связывает приём, процедуру, лабораторию и гостиничный эпизод через MDM",
      "ERA Clinic links visit, procedure, lab, and hotel episode through MDM identity",
    ),
    matrix: [
      ["Public product site", "medesk.net", "ERA Clinic"],
      ["Lab analyzers", "LIS connectors vary by project", "Lab connector: HL7/ASTM, Mythic 18 capture"],
      ["Hotel clinic", "Usually a separate MIS", "Hotel-clinic lifecycle outbox"],
      ["PII", "Clinic stores patient card", "Person PII stays in MDM; satellites keep globalPersonId"],
    ],
    modules: ["clinic"],
    industries: ["clinics", "laboratories"],
    related: [
      { cluster: "integrations", slug: "hl7-astm-lab" },
      { cluster: "use-cases", slug: "dental-clinic" },
    ],
  },
  {
    slug: "renovatio",
    name: L("Renovatio", "Renovatio", "Renovatio"),
    focus: L("stomatologiya və klinika uçotu", "учёт стоматологии и клиники", "dental and clinic records"),
    eraFit: L(
      "ERA stomatoloji ssenaridə qəbul, prosedur və kassanı eyni təşkilatda saxlayır",
      "ERA в стоматологическом сценарии держит приём, процедуру и кассу в одной организации",
      "ERA keeps dental visit, procedure, and till in one organization",
    ),
    matrix: [
      ["Public product site", "renovatio-soft.ru", "ERA Clinic"],
      ["Focus", "Dental / clinic MIS", "Clinic satellite + Finance + fiscal kit"],
      ["Lab", "Often third-party LIS", "In-house lab connector path"],
      ["AZ books", "Export to accounting", "Visit settle posts toward Finance"],
    ],
    modules: ["clinic", "finance"],
    industries: ["clinics"],
    related: [
      { cluster: "use-cases", slug: "dental-clinic" },
      { cluster: "compare", slug: "medesk" },
    ],
  },
  {
    slug: "odoo",
    name: L("Odoo", "Odoo", "Odoo"),
    focus: L("modul ERP", "модульный ERP", "modular ERP"),
    eraFit: L(
      "ERA sənaye peyklərini və Finance Core-u hazır şaquli məhsul kimi verir, boş ERP konstruktoru deyil",
      "ERA даёт отраслевые сателлиты и Finance Core как готовые вертикали, а не пустой ERP-конструктор",
      "ERA ships industry satellites and Finance Core as vertical products, not an empty ERP kit",
    ),
    matrix: [
      ["Public product site", "odoo.com", "ERA 365"],
      ["Model", "App store modules", "Satellites never import each other; orchestrator contracts"],
      ["AZ fiscal / e-Qaimə", "Localization via partners", "e-Qaimə and e-kassa in ERA ADRs"],
      ["Tenancy", "Company / multi-company", "organizationId on every tenant table"],
    ],
    modules: ["finance", "crm"],
    industries: ["wholesale", "retail"],
    related: [
      { cluster: "compare", slug: "1c" },
      { cluster: "use-cases", slug: "wholesale-distribution" },
    ],
  },
  {
    slug: "amocrm",
    name: L("amoCRM", "amoCRM", "amoCRM"),
    focus: L("satış CRM", "CRM продаж", "sales CRM"),
    eraFit: L(
      "ERA CRM lead-ləri sənaye əməliyyatı və hesab-faktura ilə eyni təşkilatda saxlayır",
      "ERA CRM держит лиды, отраслевую операцию и счёт в одной организации",
      "ERA CRM keeps leads, industry operations, and invoices in one organization",
    ),
    matrix: [
      ["Public product site", "amocrm.com", "ERA CRM"],
      ["Job", "Pipeline CRM", "CRM satellite + demo form_generic from the public site"],
      ["Accounting", "Integrations to ledgers", "Native Finance Core"],
      ["Industry", "Custom fields", "Hotel agency portal, clinic, retail satellites"],
    ],
    modules: ["crm"],
    industries: ["business-services"],
    related: [
      { cluster: "compare", slug: "bitrix24" },
      { cluster: "integrations", slug: "whatsapp-business" },
    ],
  },
  {
    slug: "r-keeper",
    name: L("R-Keeper", "R-Keeper", "R-Keeper"),
    focus: L("restoran avtomatlaşdırması", "автоматизация ресторана", "restaurant automation"),
    eraFit: L(
      "ERA F&B POS növbə, Z-hesabat və fiskal faktı eyni növbə bağlanışında saxlayır",
      "ERA F&B POS держит смену, Z-отчёт и фискальный факт на одном закрытии смены",
      "ERA F&B POS keeps shift, Z-report, and the fiscal fact on the same shift close",
    ),
    matrix: [
      ["Public product site", "r-keeper.ru", "ERA F&B POS"],
      ["Hotel F&B", "Often interfaced to PMS", "Folio charge from F&B into hotel"],
      ["Desktop till", "Classic RK clients", "ERA F&B desktop till + web"],
      ["AZ e-kassa", "Local drivers", "@era/fiscal kit"],
    ],
    modules: ["fnb", "hotel"],
    industries: ["restaurants", "hotels"],
    related: [
      { cluster: "compare", slug: "iiko" },
      { cluster: "use-cases", slug: "restaurant-fnb-pos" },
    ],
  },
  {
    slug: "hotelrunner",
    name: L("HotelRunner", "HotelRunner", "HotelRunner"),
    focus: L("channel manager və booking engine", "channel manager и booking engine", "channel manager and booking engine"),
    eraFit: L(
      "ERA hotel_distribution paketi Channex hub, birbaşa sayt bronu və B2B müqavilələri əhatə edir",
      "Пакет ERA hotel_distribution покрывает хаб Channex, прямое бронирование на сайте и B2B-контракты",
      "ERA hotel_distribution covers the Channex hub, direct site booking, and B2B contracts",
    ),
    matrix: [
      ["Public product site", "hotelrunner.com", "ERA Hotel distribution pack"],
      ["OTA", "Channel manager product", "Live OTA via Channex, org-scoped bindings"],
      ["PMS", "Often sits beside a PMS", "PMS + CM pack in one hotel satellite"],
      ["Direct web", "Booking engine", "Hotel website builder module (org switch)"],
    ],
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "integrations", slug: "booking-com" },
      { cluster: "compare", slug: "cloudbeds" },
    ],
  },
  {
    slug: "cloudbeds",
    name: L("Cloudbeds", "Cloudbeds", "Cloudbeds"),
    focus: L("otel PMS + channel", "гостиничный PMS + channel", "hotel PMS plus channel"),
    eraFit: L(
      "ERA Hotel PMS kurort və şəhər obyektində folio, agentlik və klinika hadisələrini saxlayır",
      "ERA Hotel PMS на курорте и в городе держит folio, агентства и клинические события",
      "ERA Hotel PMS keeps folio, agencies, and clinic events for resort and city properties",
    ),
    matrix: [
      ["Public product site", "cloudbeds.com", "ERA Hotel PMS"],
      ["Sanatorium", "Hotel-first", "Sanatorium packages and clinic episodes"],
      ["AZ guest ID", "Passport scan varies", "MRZ / AZ FIN preview in hotel ADR"],
      ["Placement", "Cloud", "SHARED pool or dedicated VM"],
    ],
    modules: ["hotel", "clinic"],
    industries: ["hotels", "sanatoriums"],
    related: [
      { cluster: "compare", slug: "mews" },
      { cluster: "use-cases", slug: "sanatorium-resort" },
    ],
  },
  {
    slug: "bnovo",
    name: L("Bnovo", "Bnovo", "Bnovo"),
    focus: L("otel PMS və channel manager", "гостиничный PMS и channel manager", "hotel PMS and channel manager"),
    eraFit: L(
      "ERA Hotel PMS bron iyerarxiyası, folio və gecə auditi ilə işləyir",
      "ERA Hotel PMS работает с иерархией брони, folio и ночным аудитом",
      "ERA Hotel PMS runs booking hierarchy, folio, and night audit",
    ),
    matrix: [
      ["Public product site", "bnovo.ru", "ERA Hotel PMS"],
      ["CIS hotels", "Strong CIS footprint", "AZ fiscal + e-Qaimə on the finance side"],
      ["Channel", "Built-in CM", "Channex pack"],
      ["Clinic overlay", "Not the core product", "Hotel-clinic lifecycle events"],
    ],
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "compare", slug: "travelline" },
      { cluster: "use-cases", slug: "city-hotel-pms" },
    ],
  },
  {
    slug: "planfix",
    name: L("PlanFix", "PlanFix", "PlanFix"),
    focus: L("tapşırıq və proses CRM", "CRM задач и процессов", "task and process CRM"),
    eraFit: L(
      "ERA sənaye əməliyyatını tapşırıq lövhəsi ilə əvəz etmir; peyk öz domenini saxlayır",
      "ERA не подменяет отраслевую операцию доской задач; сателлит хранит свой домен",
      "ERA does not replace industry operations with a task board; each satellite keeps its domain",
    ),
    matrix: [
      ["Public product site", "planfix.com", "ERA 365 satellites"],
      ["Job", "Tasks / processes", "Hotel, clinic, construction, logistics ops"],
      ["Accounting", "Integrations", "Finance Core"],
      ["Workforce", "Tasks for people", "Workforce hub: hire, timesheet, seats"],
    ],
    modules: ["crm", "construction"],
    industries: ["construction", "business-services"],
    related: [
      { cluster: "use-cases", slug: "construction-general-contractor" },
      { cluster: "compare", slug: "bitrix24" },
    ],
  },
  {
    slug: "travelline",
    name: L("TravelLine", "TravelLine", "TravelLine"),
    focus: L("otel bron mühərriki və channel", "гостиничный booking engine и channel", "hotel booking engine and channel"),
    eraFit: L(
      "ERA birbaşa sayt bronunu PMS folio və tarif planları ilə eyni oteldə saxlayır",
      "ERA держит прямое бронирование с сайта, folio PMS и тарифные планы в одном отеле",
      "ERA keeps direct site booking, PMS folio, and rate plans in the same hotel",
    ),
    matrix: [
      ["Public product site", "travelline.ru", "ERA Hotel PMS + distribution"],
      ["IBE", "Booking engine product", "Guest stay app / website builder"],
      ["PMS", "Often paired with a PMS", "Native PMS"],
      ["AZ payments", "Acquiring varies", "Bank/POS terminals as facts on the pay path"],
    ],
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "integrations", slug: "expedia" },
      { cluster: "compare", slug: "hotelrunner" },
    ],
  },
  {
    slug: "moysklad",
    name: L("MoySklad", "МойСклад", "MoySklad"),
    focus: L("anbar və pərakəndə uçot", "складской и розничный учёт", "inventory and retail books"),
    eraFit: L(
      "ERA Retail və Wholesale anbar hərəkətini Finance sənədi ilə bağlayır",
      "ERA Retail и Wholesale связывают складское движение с документом Finance",
      "ERA Retail and Wholesale link stock movement to a Finance document",
    ),
    matrix: [
      ["Public product site", "moysklad.ru", "ERA Retail / Wholesale"],
      ["POS", "Retail POS add-on", "Retail POS satellite"],
      ["Landed cost", "Inventory cost", "Wholesale landed-cost ADR"],
      ["AZ e-Qaimə", "Partner localizations", "Finance e-Qaimə submission ADR"],
    ],
    modules: ["retail", "wholesale", "finance"],
    industries: ["retail", "wholesale"],
    related: [
      { cluster: "use-cases", slug: "retail-chain" },
      { cluster: "compare", slug: "1c" },
    ],
  },
  {
    slug: "retailcrm",
    name: L("RetailCRM", "RetailCRM", "RetailCRM"),
    focus: L("e-ticarət və pərakəndə CRM", "CRM электронной коммерции и розницы", "e-commerce and retail CRM"),
    eraFit: L(
      "ERA Retail növbə, qaytarma və anbarı CRM-dən ayrı sənaye peykində saxlayır",
      "ERA Retail держит смену, возврат и склад в отраслевом сателлите, отдельно от CRM",
      "ERA Retail keeps shift, return, and stock in the industry satellite, separate from CRM",
    ),
    matrix: [
      ["Public product site", "retailcrm.ru", "ERA Retail + CRM"],
      ["Job", "Order CRM", "POS + stock + Finance"],
      ["Fiscal", "KKM integrations", "@era/fiscal on pay"],
      ["Loyalty", "CRM campaigns", "Retail edition flags"],
    ],
    modules: ["retail", "crm"],
    industries: ["retail"],
    related: [
      { cluster: "use-cases", slug: "retail-chain" },
      { cluster: "compare", slug: "moysklad" },
    ],
  },
  {
    slug: "clopos",
    name: L("Clopos", "Clopos", "Clopos"),
    focus: L("Bakı kafe POS, e-kassa", "POS кафе в Баку, e-kassa", "Baku cafe POS with e-kassa"),
    eraFit: L(
      "ERA F&B e-kassa faktını kit üzərindən yazır və Finance-ə ötürür",
      "ERA F&B пишет факт e-kassa через kit и передаёт его в Finance",
      "ERA F&B records the e-kassa fact through the kit and posts it to Finance",
    ),
    matrix: [
      ["Public product site", "clopos.com", "ERA F&B / Kafe"],
      ["Local AZ POS", "Cafe POS with e-kassa (F&B ADR)", "Same fiscal kit as hotel and retail"],
      ["Aggregators", "Wolt/Bolt native (ADR note)", "Documented gap on ERA F&B competitive ADR"],
      ["Hotel attach", "Cafe-first", "Hotel restaurant folio"],
    ],
    modules: ["fnb"],
    industries: ["restaurants"],
    related: [
      { cluster: "integrations", slug: "omnitech-e-kassa" },
      { cluster: "use-cases", slug: "cafe-fnb-pos" },
    ],
  },
  {
    slug: "quickresto",
    name: L("Quick Resto", "Quick Resto", "Quick Resto"),
    focus: L("bulud restoran POS", "облачный ресторанный POS", "cloud restaurant POS"),
    eraFit: L(
      "ERA F&B veb və desktop kassa, QR menyu və növbəni bir məhsulda saxlayır",
      "ERA F&B держит веб- и desktop-кассу, QR-меню и смену в одном продукте",
      "ERA F&B keeps web and desktop till, QR menu, and shift in one product",
    ),
    matrix: [
      ["Public product site", "quickresto.ru", "ERA F&B POS"],
      ["QR order", "Guest QR (vendor docs)", "F&B QR ordering capability"],
      ["Kitchen", "KDS options", "Zal / KDS / QR module flags"],
      ["Books", "Export", "Shift close toward Finance"],
    ],
    modules: ["fnb"],
    industries: ["restaurants"],
    related: [
      { cluster: "compare", slug: "poster" },
      { cluster: "use-cases", slug: "restaurant-fnb-pos" },
    ],
  },
  {
    slug: "shelter",
    name: L("Shelter", "Shelter", "Shelter"),
    focus: L("CIS otel PMS", "гостиничный PMS для СНГ", "CIS hotel PMS"),
    eraFit: L(
      "ERA Hotel PMS CIS obyektində bron, folio və agentlik portalını saxlayır",
      "ERA Hotel PMS на объекте СНГ держит бронь, folio и агентский портал",
      "ERA Hotel PMS keeps booking, folio, and the agency portal for a CIS property",
    ),
    matrix: [
      ["Public product site", "shelter.ru", "ERA Hotel PMS"],
      ["Agency", "Allotments vary", "Hotel agency portal ADR"],
      ["Sanatorium", "Hotel modules", "Sanatorium sellable packages"],
      ["Guest ID", "Local ID scan", "MRZ AZ FIN"],
    ],
    modules: ["hotel"],
    industries: ["hotels", "sanatoriums"],
    related: [
      { cluster: "compare", slug: "bnovo" },
      { cluster: "use-cases", slug: "sanatorium-resort" },
    ],
  },
  {
    slug: "exely",
    name: L("Exely", "Exely", "Exely"),
    focus: L("AZ/CIS channel hub", "channel-хаб AZ/CIS", "AZ/CIS channel hub"),
    eraFit: L(
      "ERA canlı OTA üçün Channex hub seçib; Exely adapter strategiyası ADR-də qeyd olunub",
      "Для живого OTA ERA выбрала хаб Channex; стратегия адаптера Exely зафиксирована в ADR",
      "ERA chose the Channex hub for live OTA; the Exely adapter strategy is recorded in the ADR",
    ),
    matrix: [
      ["Public product site", "exely.com", "ERA hotel_distribution"],
      ["Role", "Channel hub", "Channex is the production hub (2026-09-20 ADR)"],
      ["PMS", "Connects to PMS", "ERA Hotel PMS is the PMS"],
      ["Direct IBE", "Booking engine products", "Hotel website / guest app"],
    ],
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "integrations", slug: "booking-com" },
      { cluster: "compare", slug: "hotelrunner" },
    ],
  },
  {
    slug: "sap-business-one",
    name: L("SAP Business One", "SAP Business One", "SAP Business One"),
    focus: L("KOB ERP", "ERP для SMB", "SMB ERP"),
    eraFit: L(
      "ERA Finance Core AZN uçotu və sənaye sənədlərini KOB üçün yüngül control plane ilə verir",
      "ERA Finance Core даёт учёт в AZN и отраслевые документы для SMB на лёгкой control plane",
      "ERA Finance Core gives AZN books and industry documents for SMBs on a light control plane",
    ),
    matrix: [
      ["Public product site", "sap.com Business One", "ERA Finance Core"],
      ["Industry front", "Add-ons", "Native satellites"],
      ["AZ localization", "Partner projects", "e-Qaimə, e-kassa, AZN"],
      ["Implementation", "Partner-led ERP", "SaaS trial + calculator"],
    ],
    modules: ["finance"],
    industries: ["wholesale", "manufacturing"],
    related: [
      { cluster: "compare", slug: "odoo" },
      { cluster: "use-cases", slug: "wholesale-distribution" },
    ],
  },
  {
    slug: "opera-pms",
    name: L("Oracle Opera", "Oracle Opera", "Oracle Opera"),
    focus: L("enterprise otel PMS", "enterprise гостиничный PMS", "enterprise hotel PMS"),
    eraFit: L(
      "ERA Hotel PMS şəhər və kurort obyekti üçün bron, folio və paylama paketini verir",
      "ERA Hotel PMS даёт бронь, folio и пакет дистрибуции для городского и курортного объекта",
      "ERA Hotel PMS provides booking, folio, and the distribution pack for city and resort hotels",
    ),
    matrix: [
      ["Public product site", "oracle.com hospitality", "ERA Hotel PMS"],
      ["Segment", "Enterprise chains", "Independent and regional hotels in AZ/CIS"],
      ["Clinic overlay", "Interfaces", "Clinic satellite events"],
      ["Fiscal AZ", "Local fiscal partners", "@era/fiscal"],
    ],
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "compare", slug: "mews" },
      { cluster: "use-cases", slug: "city-hotel-pms" },
    ],
  },
  {
    slug: "megaplan",
    name: L("Megaplan", "Мегаплан", "Megaplan"),
    focus: L("tapşırıq və CRM", "задачи и CRM", "tasks and CRM"),
    eraFit: L(
      "ERA CRM və Workforce satış və kadrı sənaye əməliyyatından ayırmır",
      "ERA CRM и Workforce не отрывают продажи и кадры от отраслевой операции",
      "ERA CRM and Workforce keep sales and HR next to industry operations",
    ),
    matrix: [
      ["Public product site", "megaplan.ru", "ERA CRM + Workforce"],
      ["Job", "Tasks + CRM", "Pipeline + HR hub"],
      ["Payroll", "Integrations", "Finance payroll / 1C export ADR"],
      ["Industry", "Generic", "Satellites own ops rows"],
    ],
    modules: ["crm", "finance"],
    industries: ["business-services"],
    related: [
      { cluster: "use-cases", slug: "hr-payroll" },
      { cluster: "compare", slug: "planfix" },
    ],
  },
  {
    slug: "iiko-cloud",
    name: L("iikoCloud", "iikoCloud", "iikoCloud"),
    focus: L("bulud iiko POS", "облачный POS iiko", "cloud iiko POS"),
    eraFit: L(
      "ERA F&B bulud kassa və növbəni Finance və e-kassa ilə eyni təşkilatda saxlayır",
      "ERA F&B держит облачную кассу и смену вместе с Finance и e-kassa в одной организации",
      "ERA F&B keeps the cloud till and shift with Finance and e-kassa in one organization",
    ),
    matrix: [
      ["Public product site", "iiko.ru cloud", "ERA F&B POS"],
      ["Delivery", "Cloud POS", "SaaS F&B satellite"],
      ["Hotel", "Interface", "Folio charge"],
      ["Staff", "iiko roles", "Access card / PIN"],
    ],
    modules: ["fnb"],
    industries: ["restaurants"],
    related: [
      { cluster: "compare", slug: "iiko" },
      { cluster: "use-cases", slug: "cafe-fnb-pos" },
    ],
  },
  {
    slug: "1c-hotel",
    name: L("1C:Hotel", "1С:Отель", "1C:Hotel"),
    focus: L("1C otel konfiqurasiyası", "конфигурация 1С для отеля", "1C hotel configuration"),
    eraFit: L(
      "ERA Hotel PMS ön ofisi 1C konfiqurasiyası olmadan işlədir, uçot Finance Core-dadır",
      "ERA Hotel PMS ведёт front office без конфигурации 1С; учёт — в Finance Core",
      "ERA Hotel PMS runs the front office without a 1C configuration; books live in Finance Core",
    ),
    matrix: [
      ["Public product site", "1C hotel solutions / partners", "ERA Hotel PMS"],
      ["Stack", "1C platform", "Hotel satellite + orchestrator"],
      ["Clinic", "Separate", "Hotel-clinic bridge"],
      ["Export", "Native 1C", "Finance documents + optional 1C export"],
    ],
    modules: ["hotel", "finance"],
    industries: ["hotels"],
    related: [
      { cluster: "compare", slug: "1c" },
      { cluster: "integrations", slug: "1c-accounting" },
    ],
  },
  {
    slug: "klinikon",
    name: L("Klinikon", "Клиникон", "Klinikon"),
    focus: L("klinika MIS", "клиническая МИС", "clinic MIS"),
    eraFit: L(
      "ERA Clinic qəbul, prosedur və laboratoriyanı MDM ilə bağlayır",
      "ERA Clinic связывает приём, процедуру и лабораторию через MDM",
      "ERA Clinic links the visit, procedure, and laboratory through MDM",
    ),
    matrix: [
      ["Public product site", "klinikon.ru", "ERA Clinic"],
      ["Lab", "LIS options", "Lab connector HL7/ASTM"],
      ["Hotel", "Clinic-only", "Sanatorium hotel episodes"],
      ["PII", "MIS card", "MDM globalPersonId"],
    ],
    modules: ["clinic"],
    industries: ["clinics"],
    related: [
      { cluster: "compare", slug: "medesk" },
      { cluster: "use-cases", slug: "diagnostic-laboratory" },
    ],
  },
];

const integrations = [
  {
    slug: "omnitech-e-kassa",
    name: L("Omnitech e-kassa", "Omnitech e-kassa", "Omnitech e-kassa"),
    flow: L(
      "Ödəniş anında peyk @era/fiscal müqaviləsini çağırır; Omnitech sürücüsü yalnız kit içindədir",
      "В момент оплаты сателлит вызывает контракт @era/fiscal; драйвер Omnitech живёт только в kit",
      "At payment the satellite calls the @era/fiscal contract; the Omnitech driver lives only in the kit",
    ),
    spec: L(
      "Canlı çağırış endpointsiz sintetik çek qaytarmır. ERA KKM satmır; cihaz platforma sətridir.",
      "Живой вызов без endpoint не возвращает синтетический чек. ERA не продаёт ККМ; устройство — строка платформы.",
      "A live call with no endpoint does not return a synthetic receipt. ERA does not sell KKM; the device is a platform row.",
    ),
    modules: ["hotel", "fnb", "retail", "clinic"],
    industries: ["hotels", "restaurants", "retail"],
    related: [
      { cluster: "integrations", slug: "fiscal-printers" },
      { cluster: "compare", slug: "clopos" },
    ],
    adr: "era-fiscal-kkm-kit",
  },
  {
    slug: "mythic-18",
    name: L("Orphée Mythic 18", "Orphée Mythic 18", "Orphée Mythic 18"),
    flow: L(
      "Lab connector Mythic C2 kadrını tutur; şəxsiyyət PID və ya SID ilə normallaşır",
      "Lab connector захватывает кадр Mythic C2; идентичность нормализуется по PID или SID",
      "The lab connector captures the Mythic C2 frame; identity normalizes from PID or SID",
    ),
    spec: L(
      "18 hematologiya parametri; PCT trombokritdir, prokalsitonin deyil. Vahidlər kadrda gəlmir — alias qatı.",
      "18 гематологических параметров; PCT — тромбокрит, не прокальцитонин. Единицы в кадре не приходят — слой алиасов.",
      "18 hematology parameters; PCT is plateletcrit, not procalcitonin. Units are not in the frame — alias layer.",
    ),
    modules: ["clinic"],
    industries: ["laboratories", "clinics"],
    related: [
      { cluster: "integrations", slug: "hl7-astm-lab" },
      { cluster: "use-cases", slug: "diagnostic-laboratory" },
    ],
    adr: "era-lis-analyte-glossary",
  },
  {
    slug: "hl7-astm-lab",
    name: L("HL7 / ASTM analizatorlar", "Анализаторы HL7 / ASTM", "HL7 / ASTM analyzers"),
    flow: L(
      "Finecare və Mindray HL7 OBX göndərir; connector nümunə ID-ni OBR sahələrindən çıxarır",
      "Finecare и Mindray шлют HL7 OBX; коннектор берёт ID пробы из полей OBR",
      "Finecare and Mindray send HL7 OBX; the connector takes the sample id from OBR fields",
    ),
    spec: L(
      "ASTM və HL7 eyni lab sifarişinə bağlanır. Kod toqquşması istehsalçı+model ilə həll olunur.",
      "ASTM и HL7 садятся на один лабораторный заказ. Коллизия кодов решается парой производитель+модель.",
      "ASTM and HL7 land on one lab order. Code collisions are resolved by manufacturer+model.",
    ),
    modules: ["clinic"],
    industries: ["laboratories"],
    related: [
      { cluster: "integrations", slug: "mythic-18" },
      { cluster: "use-cases", slug: "diagnostic-laboratory" },
    ],
    adr: "era-lis-analyte-glossary",
  },
  {
    slug: "booking-com",
    name: L("Booking.com", "Booking.com", "Booking.com"),
    flow: L(
      "Canlı OTA Channex hub üzərindən gedir; rezervasiya PMS-ə normallaşmış hadisə kimi düşür",
      "Живой OTA идёт через хаб Channex; бронь падает в PMS нормализованным событием",
      "Live OTA goes through the Channex hub; the reservation lands in the PMS as a normalized event",
    ),
    spec: L(
      "Birbaşa BOOKING_COM_* proses env SaaS yolu deyil. Org-scoped binding.",
      "Прямой process env BOOKING_COM_* не является SaaS-путём. Привязка org-scoped.",
      "Direct BOOKING_COM_* process env is not the SaaS path. Bindings are org-scoped.",
    ),
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "integrations", slug: "expedia" },
      { cluster: "compare", slug: "elektraweb" },
    ],
    adr: "hotel-channel-manager-pack",
  },
  {
    slug: "expedia",
    name: L("Expedia", "Expedia", "Expedia"),
    flow: L(
      "Expedia rezervasiyası eyni Channex ARI/rezervasiya müqaviləsindən keçir",
      "Бронь Expedia проходит тот же контракт ARI/бронирования Channex",
      "An Expedia reservation uses the same Channex ARI/reservation contract",
    ),
    spec: L(
      "EXPEDIA_* env SaaS adapteri deyil. Stop-sell və availability matrisi PMS-də qalır.",
      "EXPEDIA_* env не является SaaS-адаптером. Stop-sell и матрица доступности остаются в PMS.",
      "EXPEDIA_* env is not the SaaS adapter. Stop-sell and the availability matrix stay in the PMS.",
    ),
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "integrations", slug: "booking-com" },
      { cluster: "use-cases", slug: "city-hotel-pms" },
    ],
    adr: "hotel-ota-adapter-strategy",
  },
  {
    slug: "whatsapp-business",
    name: L("WhatsApp Business", "WhatsApp Business", "WhatsApp Business"),
    flow: L(
      "Support webhook imza yoxlanandan sonra söhbət yaradır; canlı göndəriş support.channels.live olmadan sönülüdür",
      "Webhook поддержки создаёт диалог после проверки подписи; живая отправка выключена без support.channels.live",
      "The support webhook creates a thread after the signature check; live send stays off without support.channels.live",
    ),
    spec: L(
      "Sirlər EraManagedSecret-dədir. Naməlum nömrə tenant-a bağlanmamış söhbət ola bilər.",
      "Секреты в EraManagedSecret. Неизвестный номер может быть диалогом без тенанта.",
      "Secrets live in EraManagedSecret. An unknown number can be a thread with no tenant yet.",
    ),
    modules: ["crm"],
    industries: ["business-services"],
    related: [
      { cluster: "integrations", slug: "telegram" },
      { cluster: "compare", slug: "amocrm" },
    ],
    adr: "cp-ai-support-center",
  },
  {
    slug: "telegram",
    name: L("Telegram", "Telegram", "Telegram"),
    flow: L(
      "Telegram webhook secret token yoxlanılır; uğursuz yoxlama gövdəni atır",
      "Webhook Telegram проверяет secret token; при ошибке тело отбрасывается",
      "The Telegram webhook checks the secret token; a failed check drops the body",
    ),
    spec: L(
      "Cavab adapteri mock və ya unconfigured qala bilər. Sessiya başqa tenant söhbətini oxumur.",
      "Адаптер ответа может остаться mock или unconfigured. Сессия не читает чужой тенант.",
      "The reply adapter may stay mock or unconfigured. A session does not read another tenant's thread.",
    ),
    modules: ["crm"],
    industries: ["business-services"],
    related: [
      { cluster: "integrations", slug: "whatsapp-business" },
      { cluster: "use-cases", slug: "hr-payroll" },
    ],
    adr: "cp-ai-support-center",
  },
  {
    slug: "1c-accounting",
    name: L("1C mühasibat ixracı", "Экспорт в 1С", "1C accounting export"),
    flow: L(
      "Workforce və Finance sənədləri 1C ixrac ADR-i üzrə xarici mühasibata ötürülə bilər",
      "Документы Workforce и Finance могут уходить во внешнюю бухгалтерию по ADR экспорта в 1С",
      "Workforce and Finance documents can go to external books under the 1C export ADR",
    ),
    spec: L(
      "ERA Finance Core özü AZN ledger-dir; 1C məcburi deyil. İxrac ayrıca körpüdür.",
      "ERA Finance Core сам является ledger в AZN; 1С не обязателен. Экспорт — отдельный мост.",
      "ERA Finance Core is itself the AZN ledger; 1C is optional. Export is a separate bridge.",
    ),
    modules: ["finance"],
    industries: ["wholesale", "retail"],
    related: [
      { cluster: "compare", slug: "1c" },
      { cluster: "use-cases", slug: "multi-branch-finance" },
    ],
    adr: "workforce-external-payroll-and-1c-export",
  },
  {
    slug: "bank-pos-terminals",
    name: L("Bank / POS terminalları", "Банковские / POS-терминалы", "Bank / POS terminals"),
    flow: L(
      "Kart ödənişi fakt kimi yazılır; fiskal çek ayrıca @era/fiscal addımıdır",
      "Карточная оплата пишется как факт; фискальный чек — отдельный шаг @era/fiscal",
      "A card payment is stored as a fact; the fiscal receipt is a separate @era/fiscal step",
    ),
    spec: L(
      "ERA bank avadanlığı satmır. Terminal təşkilat cihaz sətridir.",
      "ERA не продаёт банковское железо. Терминал — строка устройства организации.",
      "ERA does not sell bank hardware. The terminal is an organization device row.",
    ),
    modules: ["hotel", "fnb", "retail"],
    industries: ["hotels", "restaurants", "retail"],
    related: [
      { cluster: "integrations", slug: "omnitech-e-kassa" },
      { cluster: "use-cases", slug: "retail-chain" },
    ],
    adr: "era-fiscal-kkm-kit",
  },
  {
    slug: "ip-telephony",
    name: L("IP telefoniya / ATS", "IP-телефония / АТС", "IP telephony / PBX"),
    flow: L(
      "Zəng faktı CRM və ya support söhbətinə bağlana bilər; ATS ERA-nın içində deyil",
      "Факт звонка может сесть на CRM или диалог поддержки; АТС не внутри ERA",
      "A call fact can attach to CRM or a support thread; the PBX is not inside ERA",
    ),
    spec: L(
      "İnteqrasiya hadisə və ya webhook sərhədidir. Peyklər bir-birini import etmir.",
      "Интеграция — граница события или webhook. Сателлиты не импортируют друг друга.",
      "The integration is an event or webhook boundary. Satellites never import each other.",
    ),
    modules: ["crm"],
    industries: ["clinics", "hotels", "business-services"],
    related: [
      { cluster: "integrations", slug: "whatsapp-business" },
      { cluster: "use-cases", slug: "dental-clinic" },
    ],
    adr: "satellite-integration-channels",
  },
  {
    slug: "fiscal-printers",
    name: L("Fiskal printerlər", "Фискальные принтеры", "Fiscal printers"),
    flow: L(
      "Çek sürücüsü kit-dədir; hotel, F&B, retail eyni fiscalizeForSatellite yolunu çağırır",
      "Драйвер чека в kit; hotel, F&B, retail вызывают один путь fiscalizeForSatellite",
      "The receipt driver is in the kit; hotel, F&B, and retail call the same fiscalizeForSatellite path",
    ),
    spec: L(
      "Eyni vendordan iki cihaz və qarışıq vendorlar bir org-da normaldır.",
      "Два устройства одного вендора и смешанные вендоры в одной org — норма.",
      "Two devices of the same vendor and mixed vendors in one org are normal.",
    ),
    modules: ["fnb", "retail", "hotel"],
    industries: ["restaurants", "retail"],
    related: [
      { cluster: "integrations", slug: "omnitech-e-kassa" },
      { cluster: "use-cases", slug: "restaurant-fnb-pos" },
    ],
    adr: "era-fiscal-kkm-kit",
  },
  {
    slug: "e-qaime",
    name: L("e-Qaimə", "e-Qaimə", "e-Qaimə"),
    flow: L(
      "Satış qaiməsi Finance-də yaranır; S2S göndəriş ERA_EQAIME_S2S_ENABLED bayrağı ilə açılır",
      "Счёт-фактура создаётся в Finance; S2S-отправка включается флагом ERA_EQAIME_S2S_ENABLED",
      "The sales invoice is created in Finance; S2S submit is enabled by ERA_EQAIME_S2S_ENABLED",
    ),
    spec: L(
      "RPA əsas yol olaraq qalır, DVX B2B etimadnaməsi hazır olana qədər. Hotel e-Qaimə oxu sərhədi ayrıca ADR-dir.",
      "RPA остаётся основным путём, пока нет DVX B2B credentials. Read-only граница e-Qaimə для hotel — отдельный ADR.",
      "RPA stays the primary path until DVX B2B credentials exist. The hotel e-Qaimə read-only boundary is a separate ADR.",
    ),
    modules: ["finance", "hotel"],
    industries: ["wholesale", "hotels"],
    related: [
      { cluster: "integrations", slug: "1c-accounting" },
      { cluster: "use-cases", slug: "wholesale-distribution" },
    ],
    adr: "eqaime-s2s-submission",
  },
  {
    slug: "smtp-imap",
    name: L("SMTP / IMAP", "SMTP / IMAP", "SMTP / IMAP"),
    flow: L(
      "Platform bildirişləri SMTP ilə gedir; IMAP dəstək qutusu üçün istifadə oluna bilər",
      "Платформенные уведомления идут по SMTP; IMAP может обслуживать ящик поддержки",
      "Platform notifications go over SMTP; IMAP can serve a support mailbox",
    ),
    spec: L(
      "Poçt sirləri env və ya EraManagedSecret-dədir, klient bundle-da yox.",
      "Почтовые секреты в env или EraManagedSecret, не в клиентском бандле.",
      "Mail secrets live in env or EraManagedSecret, never in the client bundle.",
    ),
    modules: ["crm", "finance"],
    industries: ["business-services"],
    related: [
      { cluster: "integrations", slug: "telegram" },
      { cluster: "use-cases", slug: "multi-branch-finance" },
    ],
    adr: "cp-ai-support-center",
  },
  {
    slug: "channex",
    name: L("Channex", "Channex", "Channex"),
    flow: L(
      "Channex canlı OTA hub-dır; ARI çıxır, rezervasiya daxil olur",
      "Channex — хаб живого OTA; ARI уходит наружу, бронь приходит внутрь",
      "Channex is the live OTA hub; ARI goes out and reservations come in",
    ),
    spec: L(
      "Vendor etimadnaməsi super-admin Channex ekranındadır. Binding org-scoped.",
      "Учётные данные вендора на экране super-admin Channex. Binding org-scoped.",
      "Vendor credentials sit on the super-admin Channex screen. Bindings are org-scoped.",
    ),
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "integrations", slug: "booking-com" },
      { cluster: "compare", slug: "exely" },
    ],
    adr: "hotel-channel-manager-pack",
  },
  {
    slug: "elektraweb-bridge",
    name: L("Elektraweb canlı körpü", "Живой мост Elektraweb", "Elektraweb live bridge"),
    flow: L(
      "Dual-run zamanı resepsiya Elektraweb-də qalır, ERA qonaq, bron və folio deltalarını güzgüləyir",
      "На dual-run ресепшен остаётся в Elektraweb, ERA зеркалит дельты гостя, брони и folio",
      "During dual-run reception stays in Elektraweb while ERA mirrors guest, reservation, and folio deltas",
    ),
    spec: L(
      "Rəsmi Elektraweb API ödənişlidir və körpünün əhatəsindən kənardır. Körpü brauzer genişlənməsidir.",
      "Официальный API Elektraweb платный и вне скоупа моста. Мост — браузерное расширение.",
      "The official Elektraweb API is paid and out of the bridge scope. The bridge is a browser extension.",
    ),
    modules: ["hotel", "clinic"],
    industries: ["hotels", "sanatoriums"],
    related: [
      { cluster: "compare", slug: "elektraweb" },
      { cluster: "use-cases", slug: "sanatorium-resort" },
    ],
    adr: "hotel-elektraweb-live-bridge",
  },
  {
    slug: "mrz-passport",
    name: L("MRZ / AZ FİN oxucu", "Считыватель MRZ / AZ FİN", "MRZ / AZ FIN reader"),
    flow: L(
      "Hotel check-in MRZ sətirini oxuyur; AZ FİN önizləməsi ayrıca ADR-dir",
      "Check-in отеля читает строку MRZ; превью AZ FİN — отдельный ADR",
      "Hotel check-in reads the MRZ line; AZ FIN preview is a separate ADR",
    ),
    spec: L(
      "Şəxsiyyət PII MDM-də qalır. Peyk globalPersonId saxlayır.",
      "PII личности остаётся в MDM. Сателлит хранит globalPersonId.",
      "Person PII stays in MDM. The satellite stores globalPersonId.",
    ),
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "use-cases", slug: "city-hotel-pms" },
      { cluster: "integrations", slug: "elektraweb-bridge" },
    ],
    adr: "hotel-mrz-az-fin",
  },
  {
    slug: "wolt-bolt-food",
    name: L("Wolt / Bolt Food", "Wolt / Bolt Food", "Wolt / Bolt Food"),
    flow: L(
      "F&B ADR Bakı kafesi üçün aqreqator sifarişini gözlənilən kanal kimi qeyd edir",
      "ADR F&B фиксирует заказ агрегатора как ожидаемый канал для бакинского кафе",
      "The F&B ADR records aggregator orders as an expected channel for a Baku cafe",
    ),
    spec: L(
      "Rəqabət sənədi Clopos-un native Wolt/Bolt kanalını və ERA boşluğunu açıq yazır. ERA tərəfində hazır status elan olunmur.",
      "Конкурентный документ прямо пишет native-канал Wolt/Bolt у Clopos и пробел ERA. На стороне ERA статус «готово» не объявляется.",
      "The competitive note states Clopos native Wolt/Bolt and the ERA gap. ERA does not claim a ready status.",
    ),
    modules: ["fnb"],
    industries: ["restaurants"],
    related: [
      { cluster: "compare", slug: "clopos" },
      { cluster: "use-cases", slug: "cafe-fnb-pos" },
    ],
    adr: "fnb-competitive-gap-closure",
  },
  {
    slug: "guest-qr-order",
    name: L("Qonaq QR sifarişi", "QR-заказ гостя", "Guest QR ordering"),
    flow: L(
      "Qonaq QR ilə menyu açır; sifariş F&B zal/mətbəx axınına düşür",
      "Гость открывает меню по QR; заказ падает в поток зала/кухни F&B",
      "The guest opens the menu by QR; the order lands on the F&B floor/kitchen flow",
    ),
    spec: L(
      "Kafe onboarding QR-i default söndürülmüş saxlaya bilər. Modul bayrağı təşkilatdadır.",
      "Онбординг Kafe может оставить QR выключенным по умолчанию. Флаг модуля на организации.",
      "Kafe onboarding may leave QR off by default. The module flag sits on the organization.",
    ),
    modules: ["fnb"],
    industries: ["restaurants"],
    related: [
      { cluster: "use-cases", slug: "cafe-fnb-pos" },
      { cluster: "integrations", slug: "omnitech-e-kassa" },
    ],
    adr: "era-kafe-edition",
  },
  {
    slug: "hotel-agency-portal",
    name: L("Hotel agentlik portalı", "Агентский портал отеля", "Hotel agency portal"),
    flow: L(
      "Agent HMAC SSO ilə otelə daxil olur; allotment və komissiya ayrıca ADR-lərdir",
      "Агент входит в отель по HMAC SSO; аллотмент и комиссия — отдельные ADR",
      "The agent enters the hotel via HMAC SSO; allotment and commission are separate ADRs",
    ),
    spec: L(
      "Portal ictimai marketing saytı deyil. Agent öz bronlarını görür.",
      "Портал не публичный маркетинговый сайт. Агент видит свои брони.",
      "The portal is not the public marketing site. The agent sees own bookings.",
    ),
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "use-cases", slug: "city-hotel-pms" },
      { cluster: "integrations", slug: "booking-com" },
    ],
    adr: "hotel-agency-portal",
  },
  {
    slug: "labor-barcode",
    name: L("Laboratoriya barkodu", "Лабораторный штрихкод", "Laboratory barcode"),
    flow: L(
      "Nümunə barkodu sifariş ID-sinə bağlanır; analizator kadrı eyni ID-ni qaytarır",
      "Штрихкод пробы вяжется к ID заказа; кадр анализатора возвращает тот же ID",
      "The sample barcode binds to the order id; the analyzer frame returns the same id",
    ),
    spec: L(
      "Mythic boş PID olanda SID istifadə olunur. Format rəqəmlərə normallaşır.",
      "У Mythic при пустом PID берётся SID. Формат нормализуется к цифрам.",
      "Mythic uses SID when PID is empty. The format normalizes to digits.",
    ),
    modules: ["clinic"],
    industries: ["laboratories"],
    related: [
      { cluster: "integrations", slug: "mythic-18" },
      { cluster: "use-cases", slug: "diagnostic-laboratory" },
    ],
    adr: "era-lis-analyte-glossary",
  },
  {
    slug: "sms-gateway",
    name: L("SMS şlüzü", "SMS-шлюз", "SMS gateway"),
    flow: L(
      "Platform bildirişi SMS adapterinə çıxa bilər; açar təşkilat və ya platform sirridir",
      "Платформенное уведомление может уйти в SMS-адаптер; ключ — секрет org или платформы",
      "A platform notification can leave through an SMS adapter; the key is an org or platform secret",
    ),
    spec: L(
      "SMS göndərişi sirr olmadan fail-fast olmalıdır. Klient bundle açar oxumur.",
      "Отправка SMS без секрета должна fail-fast. Клиентский бандл ключ не читает.",
      "SMS send must fail fast without the secret. The client bundle does not read the key.",
    ),
    modules: ["clinic", "hotel"],
    industries: ["clinics", "hotels"],
    related: [
      { cluster: "integrations", slug: "smtp-imap" },
      { cluster: "use-cases", slug: "dental-clinic" },
    ],
    adr: "managed-secrets-store",
  },
  {
    slug: "cybernet-kassa",
    name: L("Cybernet e-kassa", "Cybernet e-kassa", "Cybernet e-kassa"),
    flow: L(
      "Cybernet sürücüsü də @era/fiscal içindədir; peyk vendor klientini import etmir",
      "Драйвер Cybernet тоже внутри @era/fiscal; сателлит не импортирует клиент вендора",
      "The Cybernet driver also lives in @era/fiscal; the satellite does not import the vendor client",
    ),
    spec: L(
      "Omnitech və Cybernet eyni org-da qarışıq ola bilər.",
      "Omnitech и Cybernet могут смешиваться в одной org.",
      "Omnitech and Cybernet can mix in one org.",
    ),
    modules: ["retail", "fnb"],
    industries: ["retail", "restaurants"],
    related: [
      { cluster: "integrations", slug: "omnitech-e-kassa" },
      { cluster: "use-cases", slug: "retail-chain" },
    ],
    adr: "era-fiscal-kkm-kit",
  },
  {
    slug: "nbc-kassa",
    name: L("NBC e-kassa", "NBC e-kassa", "NBC e-kassa"),
    flow: L(
      "NBC sürücüsü kit müqaviləsinə yeni driver kimi əlavə olunur",
      "Драйвер NBC добавляется в контракт kit как новый driver",
      "The NBC driver is added to the kit contract as a new driver",
    ),
    spec: L(
      "Peyk kodu vendor adına görə şaxələnmir. Cihaz sətri vendor və etimadnamə sxemini saxlayır.",
      "Код сателлита не ветвится по имени вендора. Строка устройства хранит вендора и схему credentials.",
      "Satellite code does not branch on vendor name. The device row stores vendor and credential schema.",
    ),
    modules: ["hotel", "retail"],
    industries: ["hotels", "retail"],
    related: [
      { cluster: "integrations", slug: "fiscal-printers" },
      { cluster: "use-cases", slug: "city-hotel-pms" },
    ],
    adr: "era-fiscal-kkm-kit",
  },
  {
    slug: "direct-hotel-ibe",
    name: L("Birbaşa otel saytı bronu", "Прямое бронирование на сайте отеля", "Direct hotel website booking"),
    flow: L(
      "Qonaq otelin öz saytında otaq axtarır; website builder default sönülüdür",
      "Гость ищет номер на сайте отеля; website builder по умолчанию выключен",
      "The guest searches a room on the hotel's own site; the website builder is off by default",
    ),
    spec: L(
      "Public /site/[slug] həm modul, həm published bayrağı açıq olanda görünür.",
      "Публичный /site/[slug] виден, только когда включены и модуль, и флаг published.",
      "Public /site/[slug] is visible only when both the module and the published flag are on.",
    ),
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "integrations", slug: "channex" },
      { cluster: "use-cases", slug: "resort-hotel-pms" },
    ],
    adr: "hotel-competitive-gap-closure",
  },
  {
    slug: "sanatorium-clinic-bridge",
    name: L("Sanatoriya-klinika körpüsü", "Мост санаторий–клиника", "Sanatorium–clinic bridge"),
    flow: L(
      "GUEST_CHECKED_IN və SANATORIUM_BOOKING_CREATED hadisələri klinika epizodunu açır",
      "События GUEST_CHECKED_IN и SANATORIUM_BOOKING_CREATED открывают клинический эпизод",
      "GUEST_CHECKED_IN and SANATORIUM_BOOKING_CREATED events open the clinic episode",
    ),
    spec: L(
      "Xam DB upsert lifecycle servisini keçməməlidir. Körpü orchestrator bus üzərindədir.",
      "Сырой DB upsert не должен обходить lifecycle-сервис. Мост на шине orchestrator.",
      "A raw DB upsert must not skip the lifecycle service. The bridge sits on the orchestrator bus.",
    ),
    modules: ["hotel", "clinic"],
    industries: ["sanatoriums"],
    related: [
      { cluster: "use-cases", slug: "sanatorium-resort" },
      { cluster: "integrations", slug: "elektraweb-bridge" },
    ],
    adr: "hotel-clinic-lifecycle-outbox",
  },
  {
    slug: "buyer-portal",
    name: L("Ticarət krediti alıcı portalı", "Портал покупателя товарного кредита", "Trade-credit buyer portal"),
    flow: L(
      "Alıcı buyer login ilə satıcı Finance-ə HMAC SSO edir",
      "Покупатель через buyer login делает HMAC SSO в Finance продавца",
      "The buyer uses buyer login to HMAC-SSO into the seller's Finance",
    ),
    spec: L(
      "Portal trade_credit_control üçündür. Marketinq saytı deyil.",
      "Портал для trade_credit_control. Это не маркетинговый сайт.",
      "The portal is for trade_credit_control. It is not the marketing site.",
    ),
    modules: ["wholesale", "finance"],
    industries: ["wholesale"],
    related: [
      { cluster: "use-cases", slug: "wholesale-distribution" },
      { cluster: "integrations", slug: "e-qaime" },
    ],
    adr: "wholesale-domain-permissions-and-rbac",
  },
  {
    slug: "data-hub-fx",
    name: L("Data Hub məzənnə və təqvim", "Data Hub: курсы и календарь", "Data Hub FX and calendar"),
    flow: L(
      "Peyklər məzənnə və istehsalat təqvimini Data Hub müqaviləsindən oxuyur",
      "Сателлиты читают курс и производственный календарь из контракта Data Hub",
      "Satellites read FX and the production calendar from the Data Hub contract",
    ),
    spec: L(
      "Biznes günü Asia/Baku saatı ilə hesablanır. new Date() biznes günü üçün qadağandır.",
      "Бизнес-день считается по часам Asia/Baku. new Date() для бизнес-дня запрещён.",
      "The business day uses the Asia/Baku clock. new Date() is forbidden for business days.",
    ),
    modules: ["finance", "hotel"],
    industries: ["hotels", "wholesale"],
    related: [
      { cluster: "use-cases", slug: "multi-branch-finance" },
      { cluster: "integrations", slug: "e-qaime" },
    ],
    adr: "era-data-hub",
  },
  {
    slug: "mdm-person-access",
    name: L("MDM şəxs girişi", "Доступ к персоне MDM", "MDM person access"),
    flow: L(
      "Vətəndaş QR sessiyası ilə razılıq verir; PII MDM-də qalır",
      "Гражданин даёт согласие через QR-сессию; PII остаётся в MDM",
      "The citizen consents via a QR session; PII stays in MDM",
    ),
    spec: L(
      "Peyk şəxs kartını öz bazasına köçürmür. globalPersonId kifayətdir.",
      "Сателлит не копирует карточку персоны в свою базу. Достаточно globalPersonId.",
      "The satellite does not copy the person card into its database. globalPersonId is enough.",
    ),
    modules: ["clinic", "hotel"],
    industries: ["clinics", "hotels"],
    related: [
      { cluster: "integrations", slug: "mrz-passport" },
      { cluster: "use-cases", slug: "dental-clinic" },
    ],
    adr: "mdm-phase2-person-access-consent",
  },
];

const useCases = [
  {
    slug: "dental-clinic",
    name: L("Stomatoloji klinika", "Стоматологическая клиника", "Dental clinic"),
    workflow: L(
      "Qeydiyyat → qəbul → prosedur → kassa/e-kassa → Finance sənədi. PII MDM-dədir.",
      "Регистратура → приём → процедура → касса/e-kassa → документ Finance. PII в MDM.",
      "Front desk → visit → procedure → till/e-kassa → Finance document. PII stays in MDM.",
    ),
    modules: ["clinic", "finance"],
    industries: ["clinics"],
    related: [
      { cluster: "compare", slug: "renovatio" },
      { cluster: "integrations", slug: "omnitech-e-kassa" },
    ],
    adr: "medical-satellite-gap-analysis",
  },
  {
    slug: "sanatorium-resort",
    name: L("Sanatoriya / tibbi kurort", "Санаторий / медицинский курорт", "Sanatorium / medical resort"),
    workflow: L(
      "Paket satışı, yerləşmə, klinika epizodu və folio eyni qonaq səfərində bağlanır.",
      "Продажа пакета, размещение, клинический эпизод и folio связываются в одном пребывании гостя.",
      "Package sale, stay, clinic episode, and folio bind on one guest journey.",
    ),
    modules: ["hotel", "clinic", "finance"],
    industries: ["sanatoriums"],
    related: [
      { cluster: "integrations", slug: "sanatorium-clinic-bridge" },
      { cluster: "compare", slug: "cloudbeds" },
    ],
    adr: "hotel-sanatorium-sellable-packages",
  },
  {
    slug: "diagnostic-laboratory",
    name: L("Diaqnostik laboratoriya", "Диагностическая лаборатория", "Diagnostic laboratory"),
    workflow: L(
      "Sifariş → barkod → analizator kadrı → nəticə xəritəsi → hesabat. Mythic 18 və HL7 eyni yoldadır.",
      "Заказ → штрихкод → кадр анализатора → карта результата → отчёт. Mythic 18 и HL7 на одном пути.",
      "Order → barcode → analyzer frame → result map → report. Mythic 18 and HL7 share the path.",
    ),
    modules: ["clinic"],
    industries: ["laboratories"],
    related: [
      { cluster: "integrations", slug: "mythic-18" },
      { cluster: "integrations", slug: "hl7-astm-lab" },
    ],
    adr: "era-lis-analyte-glossary",
  },
  {
    slug: "pawnshop-lombard",
    name: L("Lombard", "Ломбард", "Pawnshop"),
    workflow: L(
      "Girov qəbulu, qiymətləndirmə, müddət və maliyyə sənədi eyni təşkilatda izlənir.",
      "Приём залога, оценка, срок и финансовый документ ведутся в одной организации.",
      "Pledge intake, appraisal, term, and the finance document stay in one organization.",
    ),
    modules: ["finance", "retail"],
    industries: ["business-services"],
    related: [
      { cluster: "use-cases", slug: "bokt-microfinance" },
      { cluster: "use-cases", slug: "leasing-company" },
    ],
    adr: "mdm-legal-entity-vs-finance-counterparty-registry",
  },
  {
    slug: "bokt-microfinance",
    name: L("BOKT / mikro maliyyə", "БОКТ / микрофинансы", "NBCO / microfinance"),
    workflow: L(
      "Müraciət, müqavilə, ödəniş qrafiki və AZN uçotu Finance Core-da bağlanır.",
      "Заявка, договор, график платежей и учёт в AZN закрываются в Finance Core.",
      "Application, contract, payment schedule, and AZN books close in Finance Core.",
    ),
    modules: ["finance", "crm"],
    industries: ["nbco-mfi"],
    related: [
      { cluster: "use-cases", slug: "leasing-company" },
      { cluster: "use-cases", slug: "pawnshop-lombard" },
    ],
    adr: "platform-billing-lines",
  },
  {
    slug: "leasing-company",
    name: L("Lizinq şirkəti", "Лизинговая компания", "Leasing company"),
    workflow: L(
      "Obyekt, ödəniş qrafiki, hesab-faktura və e-Qaimə bir müqavilə zəncirində bağlanır.",
      "Объект, график платежей, счёт и e-Qaimə закрываются в одной цепочке договора.",
      "Asset, payment schedule, invoice, and e-Qaimə close on one contract chain.",
    ),
    modules: ["finance"],
    industries: ["leasing"],
    related: [
      { cluster: "integrations", slug: "e-qaime" },
      { cluster: "use-cases", slug: "bokt-microfinance" },
    ],
    adr: "eqaime-s2s-submission",
  },
  {
    slug: "city-hotel-pms",
    name: L("Şəhər oteli PMS", "Городской отель PMS", "City hotel PMS"),
    workflow: L(
      "Bron → check-in MRZ → folio → gecə auditi → check-out. OTA Channex-dən gəlir.",
      "Бронь → check-in MRZ → folio → ночной аудит → check-out. OTA приходит из Channex.",
      "Booking → MRZ check-in → folio → night audit → check-out. OTA arrives from Channex.",
    ),
    modules: ["hotel", "finance"],
    industries: ["hotels"],
    related: [
      { cluster: "integrations", slug: "mrz-passport" },
      { cluster: "compare", slug: "bnovo" },
    ],
    adr: "hotel-fo-business-day-checkin-out",
  },
  {
    slug: "resort-hotel-pms",
    name: L("Kurort oteli PMS", "Курортный отель PMS", "Resort hotel PMS"),
    workflow: L(
      "Paket, transfer, tur və folio eyni qalma müddətində Hotel PMS-də idarə olunur.",
      "Пакет, трансфер, тур и folio ведутся в одном проживании в Hotel PMS.",
      "Package, transfer, tour, and folio are managed on one stay in Hotel PMS.",
    ),
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "use-cases", slug: "sanatorium-resort" },
      { cluster: "compare", slug: "mews" },
    ],
    adr: "hotel-transfer-tour-stay-lifecycle",
  },
  {
    slug: "restaurant-fnb-pos",
    name: L("Restoran F&B POS", "Ресторан F&B POS", "Restaurant F&B POS"),
    workflow: L(
      "Zal → mətbəx → ödəniş → e-kassa → növbə Z. Hotel restoranında folioya yükləmə mümkündür.",
      "Зал → кухня → оплата → e-kassa → Z смены. В ресторане отеля возможна загрузка на folio.",
      "Floor → kitchen → pay → e-kassa → shift Z. A hotel restaurant can post to folio.",
    ),
    modules: ["fnb", "hotel"],
    industries: ["restaurants"],
    related: [
      { cluster: "compare", slug: "iiko" },
      { cluster: "integrations", slug: "fiscal-printers" },
    ],
    adr: "fnb-outlet-capabilities-and-gate",
  },
  {
    slug: "cafe-fnb-pos",
    name: L("Kafe POS", "POS кафе", "Cafe POS"),
    workflow: L(
      "ERA Kafe qeydiyyatı Gate-i həmişə açır; Zal/KDS/QR default sönülü qala bilər.",
      "Онбординг ERA Kafe всегда включает Gate; Zal/KDS/QR могут остаться выключенными.",
      "ERA Kafe onboarding always bills Gate; Zal/KDS/QR may stay off by default.",
    ),
    modules: ["fnb"],
    industries: ["restaurants"],
    related: [
      { cluster: "compare", slug: "clopos" },
      { cluster: "integrations", slug: "guest-qr-order" },
    ],
    adr: "era-kafe-edition",
  },
  {
    slug: "construction-general-contractor",
    name: L("Tikinti baş podratçı", "Генподрядчик строительства", "Construction general contractor"),
    workflow: L(
      "Obyekt, briqada, tabel və anbar hərəkəti tikinti peykində, uçot Finance-dədir.",
      "Объект, бригада, табель и складское движение в строительном сателлите, учёт в Finance.",
      "Site, brigade, timesheet, and stock movement live in the construction satellite; books in Finance.",
    ),
    modules: ["construction", "finance"],
    industries: ["construction"],
    related: [
      { cluster: "use-cases", slug: "hr-payroll" },
      { cluster: "compare", slug: "planfix" },
    ],
    adr: "workforce-timesheet-construction-bridge",
  },
  {
    slug: "retail-chain",
    name: L("Pərakəndə şəbəkə", "Розничная сеть", "Retail chain"),
    workflow: L(
      "Növbə açılışı, satış, qaytarma, Z və anbar. Hər outlet ayrıca POS-dur.",
      "Открытие смены, продажа, возврат, Z и склад. Каждый outlet — отдельный POS.",
      "Shift open, sale, return, Z, and stock. Each outlet is its own POS.",
    ),
    modules: ["retail", "finance"],
    industries: ["retail"],
    related: [
      { cluster: "compare", slug: "moysklad" },
      { cluster: "integrations", slug: "bank-pos-terminals" },
    ],
    adr: "retail-competitive-gap-closure",
  },
  {
    slug: "wholesale-distribution",
    name: L("Topdan paylama", "Оптовая дистрибуция", "Wholesale distribution"),
    workflow: L(
      "Sifariş, yığım, landed cost, alıcı portalı və e-Qaimə bir topdan axınında bağlanır.",
      "Заказ, сборка, landed cost, портал покупателя и e-Qaimə закрываются в одном оптовом потоке.",
      "Order, pick, landed cost, buyer portal, and e-Qaimə close in one wholesale flow.",
    ),
    modules: ["wholesale", "finance"],
    industries: ["wholesale"],
    related: [
      { cluster: "integrations", slug: "buyer-portal" },
      { cluster: "integrations", slug: "e-qaime" },
    ],
    adr: "landed-cost-allocation",
  },
  {
    slug: "auto-service",
    name: L("Avtoservis", "Автосервис", "Auto service"),
    workflow: L(
      "Qəbul, iş sifarişi, ehtiyat hissəsi, kassa və Finance sənədi bir avtoservis növbəsində bağlanır.",
      "Приёмка, заказ-наряд, запчасть, касса и документ Finance закрываются в одной смене автосервиса.",
      "Intake, work order, part, till, and Finance document close in one auto-service shift.",
    ),
    modules: ["auto-service", "finance"],
    industries: ["auto-service"],
    related: [
      { cluster: "use-cases", slug: "retail-chain" },
      { cluster: "integrations", slug: "omnitech-e-kassa" },
    ],
    adr: "satellite-finance-bridge-pattern",
  },
  {
    slug: "logistics-fleet",
    name: L("Logistika / avtopark", "Логистика / автопарк", "Logistics / fleet"),
    workflow: L(
      "Reys, sürücü, status və maliyyə bağlanışı logistika peykindədir.",
      "Рейс, водитель, статус и финансовое закрытие в логистическом сателлите.",
      "Trip, driver, status, and finance close live in the logistics satellite.",
    ),
    modules: ["logistics", "finance"],
    industries: ["logistics"],
    related: [
      { cluster: "use-cases", slug: "wholesale-distribution" },
      { cluster: "use-cases", slug: "hr-payroll" },
    ],
    adr: "logistics-competitive-gap-closure",
  },
  {
    slug: "hr-payroll",
    name: L("HR və əməkhaqqı", "HR и зарплата", "HR and payroll"),
    workflow: L(
      "İşə qəbul, ştat, tabel, məzuniyyət və 1C ixracı Workforce hub-dadır.",
      "Найм, штатное расписание, табель, отпуск и экспорт в 1С живут в Workforce hub.",
      "Hire, staff schedule, timesheet, leave, and 1C export live in the Workforce hub.",
    ),
    modules: ["finance"],
    industries: ["business-services"],
    related: [
      { cluster: "integrations", slug: "1c-accounting" },
      { cluster: "use-cases", slug: "construction-general-contractor" },
    ],
    adr: "workforce-identity-and-hr-provisioning",
  },
  {
    slug: "multi-branch-finance",
    name: L("Çoxfiliallı maliyyə", "Мультифилиальный учёт", "Multi-branch finance"),
    workflow: L(
      "DEPARTMENT pul sərhədidir; SHARED/DEDICATED yerləşdirmə ayrıdır. Filial subconto ölçüsüdür.",
      "DEPARTMENT — денежная граница; SHARED/DEDICATED — размещение. Филиал — измерение subconto.",
      "DEPARTMENT is the money boundary; SHARED/DEDICATED is placement. Branch is a subconto dimension.",
    ),
    modules: ["finance"],
    industries: ["wholesale", "retail"],
    related: [
      { cluster: "integrations", slug: "data-hub-fx" },
      { cluster: "compare", slug: "1c" },
    ],
    adr: "subconto-branch-dimension",
  },
  {
    slug: "hotel-night-audit",
    name: L("Otel gecə auditi", "Ночной аудит отеля", "Hotel night audit"),
    workflow: L(
      "Biznes günü Asia/Baku ilə bağlanır; açıq folio və gəlməyənlər yoxlanır.",
      "Бизнес-день закрывается по Asia/Baku; проверяются открытые folio и незаезды.",
      "The business day closes on Asia/Baku; open folios and no-shows are checked.",
    ),
    modules: ["hotel", "finance"],
    industries: ["hotels"],
    related: [
      { cluster: "use-cases", slug: "city-hotel-pms" },
      { cluster: "integrations", slug: "data-hub-fx" },
    ],
    adr: "hotel-fo-business-day-checkin-out",
  },
  {
    slug: "hotel-housekeeping",
    name: L("Otel housekeeping", "Housekeeping отеля", "Hotel housekeeping"),
    workflow: L(
      "Otaq statusu, təmizlik növbəsi və FO zənciri eyni Hotel PMS-də bağlanır.",
      "Статус номера, смена уборки и цепочка FO закрываются в одном Hotel PMS.",
      "Room status, cleaning shift, and the front-office chain close in one Hotel PMS.",
    ),
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "use-cases", slug: "city-hotel-pms" },
      { cluster: "use-cases", slug: "resort-hotel-pms" },
    ],
    adr: "hotel-housekeeping-ops",
  },
  {
    slug: "clinic-lab-orders",
    name: L("Klinika laboratoriya sifarişi", "Лабораторный заказ клиники", "Clinic lab order"),
    workflow: L(
      "Həkim sifarişi, nümunə, analizator və nəticə eyni klinikada bağlanır.",
      "Заказ врача, проба, анализатор и результат закрываются в одной клинике.",
      "Physician order, sample, analyzer, and result close in one clinic.",
    ),
    modules: ["clinic"],
    industries: ["clinics", "laboratories"],
    related: [
      { cluster: "use-cases", slug: "diagnostic-laboratory" },
      { cluster: "integrations", slug: "labor-barcode" },
    ],
    adr: "clinic-physio-site-catalog",
  },
  {
    slug: "fnb-kitchen-kds",
    name: L("Mətbəx KDS", "Кухонный KDS", "Kitchen KDS"),
    workflow: L(
      "Zal sifarişi mətbəx ekranına düşür; KDS F&B modul bayrağı kimi açılır.",
      "Заказ зала падает на кухонный экран; KDS включается флагом модуля F&B.",
      "A floor order lands on the kitchen screen; KDS opens as an F&B module flag.",
    ),
    modules: ["fnb"],
    industries: ["restaurants"],
    related: [
      { cluster: "use-cases", slug: "restaurant-fnb-pos" },
      { cluster: "integrations", slug: "guest-qr-order" },
    ],
    adr: "fnb-outlet-capabilities-and-gate",
  },
  {
    slug: "retail-shift-close",
    name: L("Pərakəndə növbə bağlanışı", "Закрытие розничной смены", "Retail shift close"),
    workflow: L(
      "Növbə Z, fiskal yoxlama və Finance hadisəsi eyni bağlanışdadır.",
      "Z смены, фискальная проверка и событие Finance на одном закрытии.",
      "Shift Z, fiscal check, and the Finance event share one close.",
    ),
    modules: ["retail", "finance"],
    industries: ["retail"],
    related: [
      { cluster: "use-cases", slug: "retail-chain" },
      { cluster: "integrations", slug: "cybernet-kassa" },
    ],
    adr: "retail-domain-permissions-and-rbac",
  },
  {
    slug: "wholesale-landed-cost",
    name: L("Topdan landed cost", "Оптовый landed cost", "Wholesale landed cost"),
    workflow: L(
      "Gömrük və çatdırılma maya dəyəri topdan partiyaya landed cost kimi paylanır.",
      "Таможня и доставка распределяются на партию как landed cost.",
      "Customs and freight allocate onto the lot as landed cost.",
    ),
    modules: ["wholesale", "finance"],
    industries: ["wholesale"],
    related: [
      { cluster: "use-cases", slug: "wholesale-distribution" },
      { cluster: "compare", slug: "moysklad" },
    ],
    adr: "landed-cost-allocation",
  },
  {
    slug: "construction-timesheet",
    name: L("Tikinti tabeli", "Строительный табель", "Construction timesheet"),
    workflow: L(
      "Sahə davamiyyəti Workforce tabelinə və tikinti körpüsünə eyni gün düşür.",
      "Явка на площадке падает в табель Workforce и строительный мост.",
      "Site attendance lands on the Workforce timesheet and the construction bridge.",
    ),
    modules: ["construction"],
    industries: ["construction"],
    related: [
      { cluster: "use-cases", slug: "construction-general-contractor" },
      { cluster: "use-cases", slug: "hr-payroll" },
    ],
    adr: "workforce-timesheet-construction-bridge",
  },
  {
    slug: "auto-work-order",
    name: L("Avtoservis iş sifarişi", "Заказ-наряд автосервиса", "Auto service work order"),
    workflow: L(
      "Avtomobil qəbulu, işlər, hissələr və ödəniş bir sifarişdədir.",
      "Приёмка авто, работы, запчасти и оплата в одном заказе.",
      "Vehicle intake, jobs, parts, and payment sit on one order.",
    ),
    modules: ["auto-service"],
    industries: ["auto-service"],
    related: [
      { cluster: "use-cases", slug: "auto-service" },
      { cluster: "integrations", slug: "bank-pos-terminals" },
    ],
    adr: "satellite-organization-bind",
  },
  {
    slug: "logistics-last-mile",
    name: L("Son mil çatdırılma", "Доставка последней мили", "Last-mile delivery"),
    workflow: L(
      "Sifariş, marşrut, status və təhvil logistika peykində izlənir.",
      "Заказ, маршрут, статус и вручение ведутся в логистическом сателлите.",
      "Order, route, status, and handoff are tracked in the logistics satellite.",
    ),
    modules: ["logistics"],
    industries: ["logistics"],
    related: [
      { cluster: "use-cases", slug: "logistics-fleet" },
      { cluster: "use-cases", slug: "retail-chain" },
    ],
    adr: "logistics-domain-permissions-and-rbac",
  },
  {
    slug: "clinic-appointments",
    name: L("Klinika qəbul cədvəli", "Расписание приёма клиники", "Clinic appointment schedule"),
    workflow: L(
      "Slot, həkim, pasiyent MDM və qəbul kartı eyni gündə bağlanır.",
      "Слот, врач, пациент MDM и карта приёма закрываются в один день.",
      "Slot, physician, MDM patient, and visit card close on the same day.",
    ),
    modules: ["clinic"],
    industries: ["clinics"],
    related: [
      { cluster: "use-cases", slug: "dental-clinic" },
      { cluster: "integrations", slug: "mdm-person-access" },
    ],
    adr: "mdm-workforce-person-cache",
  },
  {
    slug: "hotel-channel-sales",
    name: L("Otel kanal satışları", "Канальные продажи отеля", "Hotel channel sales"),
    workflow: L(
      "ARI, stop-sell, birbaşa sayt və B2B müqavilə hotel_distribution paketindədir.",
      "ARI, stop-sell, прямой сайт и B2B-контракт в пакете hotel_distribution.",
      "ARI, stop-sell, direct site, and B2B contract sit in the hotel_distribution pack.",
    ),
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "integrations", slug: "channex" },
      { cluster: "compare", slug: "hotelrunner" },
    ],
    adr: "hotel-b2b-sales-contracts",
  },
  {
    slug: "fnb-staff-card",
    name: L("F&B işçi kartı", "Карта сотрудника F&B", "F&B staff card"),
    workflow: L(
      "Kassir kartla daxil olur; PIN ehtiyat yoldur. PIN yalnız hash saxlanır.",
      "Кассир входит по карте; PIN — запасной путь. PIN хранится только как hash.",
      "The cashier signs in with a card; PIN is the fallback. PIN is stored hashed only.",
    ),
    modules: ["fnb"],
    industries: ["restaurants"],
    related: [
      { cluster: "use-cases", slug: "cafe-fnb-pos" },
      { cluster: "use-cases", slug: "restaurant-fnb-pos" },
    ],
    adr: "fnb-staff-access-card",
  },
  {
    slug: "finance-vat-deposit",
    name: L("ƏDV depozit marşrutu", "Маршрут депозита НДС", "VAT deposit routing"),
    workflow: L(
      "ƏDV depoziti Finance sənədində ayrılır; e-taxes uzlaşması e-Qaimə etimadnaməsi olanda açılır.",
      "Депозит НДС выделяется в документе Finance; сверка e-taxes открывается при credentials e-Qaimə.",
      "VAT deposit is split on the Finance document; e-taxes reconcile opens when e-Qaimə credentials exist.",
    ),
    modules: ["finance"],
    industries: ["wholesale", "retail"],
    related: [
      { cluster: "integrations", slug: "e-qaime" },
      { cluster: "use-cases", slug: "multi-branch-finance" },
    ],
    adr: "vat-deposit-routing",
  },
  {
    slug: "clinic-physio",
    name: L("Fizioterapiya kabineti", "Кабинет физиотерапии", "Physiotherapy cabinet"),
    workflow: L(
      "Prosedur kataloqu, seans və ödəniş klinika peykində eyni kartda bağlanır.",
      "Каталог процедур, сеанс и оплата закрываются в одной карте клинического сателлита.",
      "Procedure catalog, session, and payment live in the clinic satellite.",
    ),
    modules: ["clinic"],
    industries: ["clinics"],
    related: [
      { cluster: "use-cases", slug: "clinic-appointments" },
      { cluster: "use-cases", slug: "sanatorium-resort" },
    ],
    adr: "clinic-physio-site-catalog",
  },
  {
    slug: "sanatorium-packages",
    name: L("Sanatoriya paketləri", "Пакеты санатория", "Sanatorium packages"),
    workflow: L(
      "Satıla bilən paket gecələmə və tibbi xidməti bir qiymətdə birləşdirir.",
      "Продаваемый пакет объединяет проживание и медуслугу в одной цене.",
      "A sellable package combines stay and medical service in one price.",
    ),
    modules: ["hotel", "clinic"],
    industries: ["sanatoriums"],
    related: [
      { cluster: "use-cases", slug: "sanatorium-resort" },
      { cluster: "integrations", slug: "sanatorium-clinic-bridge" },
    ],
    adr: "hotel-sanatorium-sellable-packages",
  },
  {
    slug: "hotel-folio-desk",
    name: L("Otel folio masası", "Стойка folio отеля", "Hotel folio desk"),
    workflow: L(
      "Folio sətirləri, ödəyici otaq və komissiya əsası resepsiya kartındadır.",
      "Строки folio, плательщик номера и база комиссии на карте ресепшен.",
      "Folio lines, room payer, and commission basis sit on the reception card.",
    ),
    modules: ["hotel", "finance"],
    industries: ["hotels"],
    related: [
      { cluster: "use-cases", slug: "city-hotel-pms" },
      { cluster: "use-cases", slug: "hotel-night-audit" },
    ],
    adr: "hotel-folio-desk",
  },
  {
    slug: "crm-demo-lead",
    name: L("Saytdan demo lead", "Демо-лид с сайта", "Demo lead from the site"),
    workflow: L(
      "İctimai demo formu CRM form_generic bağlantısına lead kimi düşür.",
      "Публичная демо-форма падает лидом в подключение CRM form_generic.",
      "The public demo form lands on the CRM form_generic connection.",
    ),
    modules: ["crm"],
    industries: ["business-services"],
    related: [
      { cluster: "compare", slug: "amocrm" },
      { cluster: "integrations", slug: "smtp-imap" },
    ],
    adr: "public-site-catalog-read-path",
  },
  {
    slug: "manufacturing-stock",
    name: L("İstehsalat anbarı", "Производственный склад", "Manufacturing stock"),
    workflow: L(
      "Xammal, buraxılış və maya dəyəri anbar və Finance sənədləri ilə bağlanır.",
      "Сырьё, выпуск и себестоимость связываются складскими и финансовыми документами.",
      "Raw material, output, and cost bind through stock and Finance documents.",
    ),
    modules: ["wholesale", "finance"],
    industries: ["manufacturing"],
    related: [
      { cluster: "use-cases", slug: "wholesale-landed-cost" },
      { cluster: "compare", slug: "sap-business-one" },
    ],
    adr: "wholesale-competitive-gap-closure",
  },
  {
    slug: "hotel-group-booking",
    name: L("Otel qrup bronu", "Групповая бронь отеля", "Hotel group booking"),
    workflow: L(
      "Qrup, otaq siyahısı və ortaq folio bron iyerarxiyasında idarə olunur.",
      "Группа, список номеров и общее folio ведутся в иерархии брони.",
      "Group, rooming list, and shared folio are managed in the booking hierarchy.",
    ),
    modules: ["hotel"],
    industries: ["hotels"],
    related: [
      { cluster: "use-cases", slug: "city-hotel-pms" },
      { cluster: "integrations", slug: "hotel-agency-portal" },
    ],
    adr: "hotel-booking-hierarchy",
  },
];

function pick(map, locale) {
  return map[locale];
}

const MODULE_LABEL = {
  az: {
    hotel: "Hotel PMS",
    clinic: "Klinika",
    finance: "Finance Core",
    crm: "CRM",
    fnb: "F&B / Kafe",
    retail: "Pərakəndə",
    wholesale: "Topdan",
    construction: "Tikinti",
    logistics: "Logistika",
    "auto-service": "Avtoservis",
  },
  ru: {
    hotel: "Hotel PMS",
    clinic: "Клиника",
    finance: "Finance Core",
    crm: "CRM",
    fnb: "F&B / Kafe",
    retail: "Розница",
    wholesale: "Опт",
    construction: "Строительство",
    logistics: "Логистика",
    "auto-service": "Автосервис",
  },
  en: {
    hotel: "Hotel PMS",
    clinic: "Clinic",
    finance: "Finance Core",
    crm: "CRM",
    fnb: "F&B / Kafe",
    retail: "Retail",
    wholesale: "Wholesale",
    construction: "Construction",
    logistics: "Logistics",
    "auto-service": "Auto service",
  },
};

const INDUSTRY_LABEL = {
  az: {
    hotels: "Otellər",
    sanatoriums: "Sanatoriyalar",
    restaurants: "Restoranlar",
    retail: "Pərakəndə",
    wholesale: "Topdan",
    clinics: "Klinikalar",
    construction: "Tikinti",
    logistics: "Logistika",
    "business-services": "Biznes xidmətləri",
    laboratories: "Laboratoriyalar",
    leasing: "Lizinq",
    manufacturing: "İstehsalat",
    "nbco-mfi": "BOKT / mikromaliyyə",
    "auto-service": "Avtoservis",
  },
  ru: {
    hotels: "Отели",
    sanatoriums: "Санатории",
    restaurants: "Рестораны",
    retail: "Розница",
    wholesale: "Опт",
    clinics: "Клиники",
    construction: "Строительство",
    logistics: "Логистика",
    "business-services": "Бизнес-услуги",
    laboratories: "Лаборатории",
    leasing: "Лизинг",
    manufacturing: "Производство",
    "nbco-mfi": "НБКО / МФО",
    "auto-service": "Автосервис",
  },
  en: {
    hotels: "Hotels",
    sanatoriums: "Sanatoriums",
    restaurants: "Restaurants",
    retail: "Retail",
    wholesale: "Wholesale",
    clinics: "Clinics",
    construction: "Construction",
    logistics: "Logistics",
    "business-services": "Business services",
    laboratories: "Laboratories",
    leasing: "Leasing",
    manufacturing: "Manufacturing",
    "nbco-mfi": "NBCO / MFI",
    "auto-service": "Auto service",
  },
};

function labelList(keys, table, locale) {
  return keys.map((key) => table[locale][key] || key).join(", ");
}

function endSentence(value) {
  const text = String(value ?? "").replace(/\s*$/, "");
  return /[.!?…]$/.test(text) ? text : `${text}.`;
}

function relatedLinks(related, locale) {
  return related.map((r) => ({
    cluster: r.cluster,
    slug: r.slug,
    path: `/${r.cluster}/${r.slug}`,
    locale,
  }));
}

function faqCompare(entity, locale) {
  const name = pick(entity.name, locale);
  const price = PRICE_ON_REQUEST[locale];
  if (locale === "az") {
    return [
      { q: `${name} qiyməti nə qədərdir?`, a: `${name}: ${price}. ERA 365 qiyməti kalkulyatorda AZN ilə göstərilir.` },
      { q: `ERA 365 ${name}-i tam əvəz edirmi?`, a: `${pick(entity.eraFit, locale)}. Köçürmə tarif, folio, fiskal cihaz və heyət rollarından asılıdır; demo zamanı sərhədlər açıq deyilir.` },
      { q: "Müqayisə haradan götürülüb?", a: "Yalnız rəsmi ictimai səhifələr və ERA 365 məhsul sərhədləri. Təsdiqlənməyən rəqəm yazılmır." },
      { q: "Azərbaycan fiskalı nəzərə alınırmı?", a: copy.az.localBody },
    ];
  }
  if (locale === "ru") {
    return [
      { q: `Сколько стоит ${name}?`, a: `${name}: ${price}. Цена ERA 365 в AZN указана в калькуляторе.` },
      { q: `Заменяет ли ERA 365 ${name} полностью?`, a: `${pick(entity.eraFit, locale)}. Миграция зависит от тарифов, folio, фискальных устройств и ролей персонала; границы называются на демо.` },
      { q: "Откуда факты сравнения?", a: "Только официальные публичные страницы и границы продуктов ERA 365. Неподтверждённые цифры не пишутся." },
      { q: "Учитывается ли фискализация Азербайджана?", a: copy.ru.localBody },
    ];
  }
  return [
    { q: `What does ${name} cost?`, a: `${name}: ${price}. ERA 365 pricing in AZN is on the calculator.` },
    { q: `Does ERA 365 fully replace ${name}?`, a: `${pick(entity.eraFit, locale)}. Migration depends on rates, folio, fiscal devices, and staff roles; boundaries are stated on the demo.` },
    { q: "Where do the comparison facts come from?", a: "Only official public pages and ERA 365 product boundaries. Unverified figures are not published." },
    { q: "Is Azerbaijan fiscalization covered?", a: copy.en.localBody },
  ];
}

function faqInteg(entity, locale) {
  const name = pick(entity.name, locale);
  if (locale === "az") {
    return [
      { q: `${name} ERA 365-ə necə bağlanır?`, a: `${pick(entity.flow, locale)} ${copy.az.localBody}` },
      { q: "Hansı spesifikasiya təsdiqlənib?", a: pick(entity.spec, locale) },
      { q: "Hansı ERA məhsulları iştirak edir?", a: `Bu bağlantı ${labelList(entity.modules, MODULE_LABEL, locale)} məhsullarında işləyir. Peyklər bir-birini import etmir; hadisələr orkestrator müqaviləsi ilə gedir.` },
      { q: "Sirlər harada saxlanır?", a: "İnteqrasiya açarları mühit dəyişənlərində və ya idarə olunan sirr anbarındadır; brauzer koduna yazılmır." },
    ];
  }
  if (locale === "ru") {
    return [
      { q: `Как ${name} подключается к ERA 365?`, a: `${pick(entity.flow, locale)} ${copy.ru.localBody}` },
      { q: "Какая спецификация подтверждена?", a: pick(entity.spec, locale) },
      { q: "Какие продукты ERA участвуют?", a: `Связка работает в продуктах ${labelList(entity.modules, MODULE_LABEL, locale)}. Сателлиты не импортируют друг друга; события идут через контракт оркестратора.` },
      { q: "Где хранятся секреты?", a: "Ключи интеграции лежат в переменных окружения или в управляемом хранилище секретов и не попадают в браузерный код." },
    ];
  }
  return [
    { q: `How does ${name} connect to ERA 365?`, a: `${pick(entity.flow, locale)} ${copy.en.localBody}` },
    { q: "Which specification is confirmed?", a: pick(entity.spec, locale) },
    { q: "Which ERA products take part?", a: `This connection runs in ${labelList(entity.modules, MODULE_LABEL, locale)}. Satellites do not import each other; events travel through the orchestrator contract.` },
    { q: "Where are secrets stored?", a: "Integration keys live in environment variables or the managed secret store. They are not written into browser code." },
  ];
}

function faqUse(entity, locale) {
  const name = pick(entity.name, locale);
  if (locale === "az") {
    return [
      { q: `${name} üçün ERA 365 hansı addımları bağlayır?`, a: `${pick(entity.workflow, locale)} Şəxsi məlumat MDM-də qalır; sənaye peyki yalnız globalPersonId saxlayır.` },
      { q: "Hansı məhsullar iştirak edir?", a: `${labelList(entity.modules, MODULE_LABEL, locale)}. Hər məhsul öz əməliyyat sətirlərini saxlayır, maliyyə sənədi isə Finance Core-a gedir.` },
      { q: "Hansı sənaye səhifələri bağlıdır?", a: `${labelList(entity.industries, INDUSTRY_LABEL, locale)}. Demo zamanı obyektin real növbəsi və fiskal cihazı yoxlanır.` },
      { q: "Yerli tələblər varmı?", a: copy.az.localBody },
    ];
  }
  if (locale === "ru") {
    return [
      { q: `Какие шаги закрывает ERA 365 для «${name}»?`, a: `${pick(entity.workflow, locale)} Персональные данные остаются в MDM; отраслевой сателлит хранит только globalPersonId.` },
      { q: "Какие продукты участвуют?", a: `${labelList(entity.modules, MODULE_LABEL, locale)}. Каждый продукт хранит свои операционные строки, финансовый документ уходит в Finance Core.` },
      { q: "Какие отраслевые страницы связаны?", a: `${labelList(entity.industries, INDUSTRY_LABEL, locale)}. На демо проверяются реальная смена объекта и фискальное устройство.` },
      { q: "Есть ли местные требования?", a: copy.ru.localBody },
    ];
  }
  return [
    { q: `Which steps does ERA 365 close for ${name}?`, a: `${pick(entity.workflow, locale)} Personal data stays in MDM; the industry satellite keeps only globalPersonId.` },
    { q: "Which products take part?", a: `${labelList(entity.modules, MODULE_LABEL, locale)}. Each product keeps its own operational rows, and the finance document posts to Finance Core.` },
    { q: "Which industry pages are linked?", a: `${labelList(entity.industries, INDUSTRY_LABEL, locale)}. The demo checks the property's real shift and fiscal device.` },
    { q: "Are local requirements covered?", a: copy.en.localBody },
  ];
}

function pageCompare(entity, locale, sortOrder) {
  const t = copy[locale];
  const name = pick(entity.name, locale);
  const pathName = `/compare/${entity.slug}`;
  const h1 =
    locale === "az"
      ? `ERA 365 və ${name}`
      : locale === "ru"
        ? `ERA 365 и ${name}`
        : `ERA 365 vs ${name}`;
  const lead =
    locale === "az"
      ? `${name} — ${pick(entity.focus, locale)}. ${pick(entity.eraFit, locale)}.`
      : locale === "ru"
        ? `${name} — ${pick(entity.focus, locale)}. ${pick(entity.eraFit, locale)}.`
        : `${name} is ${pick(entity.focus, locale)}. ${pick(entity.eraFit, locale)}.`;
  const matrix = entity.matrix.map(([cap, competitor, era]) => ({
    capability: localizeMatrixCell(cap, locale),
    competitor: localizeMatrixCell(competitor, locale),
    era: localizeMatrixCell(era, locale),
  }));
  const matrixFacts = matrix
    .map((row) => `${row.capability}: ${row.competitor} / ${row.era}`)
    .join(". ");
  return {
    cluster: "compare",
    slug: entity.slug,
    locale,
    status: "PUBLISHED",
    sortOrder,
    metaTitle: `${h1} | ERA 365`,
    metaDescription: lead.slice(0, 158),
    h1,
    lead,
    canonicalPath: pathName,
    content: {
      kicker: t.compareKicker,
      competitorName: name,
      competitorPricing: PRICE_ON_REQUEST[locale],
      sections: [
        {
          heading: locale === "az" ? `${name} nə üçündür` : locale === "ru" ? `Для чего ${name}` : `What ${name} is for`,
          body:
            locale === "az"
              ? `${name} bazarda ${pick(entity.focus, locale)} kimi tanınır. Bu səhifə rəsmi ictimai təsvirə və ERA 365 məhsul sərhədlərinə əsaslanır. Rəqib qiyməti rəsmi saytda yoxdursa, «${PRICE_ON_REQUEST.az}» yazılır. Cədvəl yalnız yoxlanıla bilən faktları saxlayır: ${matrixFacts}.`
              : locale === "ru"
                ? `${name} на рынке известен как ${pick(entity.focus, locale)}. Страница опирается на официальное публичное описание и границы продуктов ERA 365. Если публичной цены нет, указано «${PRICE_ON_REQUEST.ru}». В таблице только проверяемые факты: ${matrixFacts}.`
                : `${name} is known in the market as ${pick(entity.focus, locale)}. This page uses the official public description and ERA 365 product boundaries. When a public price is missing, the page states “${PRICE_ON_REQUEST.en}”. The table keeps only verifiable facts: ${matrixFacts}.`,
        },
        {
          heading: locale === "az" ? "ERA 365 bu işi necə bağlayır" : locale === "ru" ? "Как ERA 365 закрывает эту работу" : "How ERA 365 covers this job",
          body:
            locale === "az"
              ? `${pick(entity.eraFit, locale)}. Əlaqəli məhsullar: ${labelList(entity.modules, MODULE_LABEL, locale)}. Sənaye səhifələri: ${labelList(entity.industries, INDUSTRY_LABEL, locale)}. ${t.localBody}`
              : locale === "ru"
                ? `${pick(entity.eraFit, locale)}. Связанные продукты: ${labelList(entity.modules, MODULE_LABEL, locale)}. Отраслевые страницы: ${labelList(entity.industries, INDUSTRY_LABEL, locale)}. ${t.localBody}`
                : `${pick(entity.eraFit, locale)}. Related products: ${labelList(entity.modules, MODULE_LABEL, locale)}. Industry pages: ${labelList(entity.industries, INDUSTRY_LABEL, locale)}. ${t.localBody}`,
        },
        {
          heading: locale === "az" ? "Köçürmə və sərhədlər" : locale === "ru" ? "Миграция и границы" : "Migration and boundaries",
          body:
            locale === "az"
              ? `${name} ilə ERA 365 arasında tam əvəzetmə obyektin tarif, folio, fiskal cihaz və heyət rollarından asılıdır. ERA 365 hər əlavə modul üçün xüsusiyyət-xüsusiyyət eynilik vəd etmir. Demo zamanı cari yığın, e-kassa və e-Qaimə axını yoxlanır. ${t.eraPrice}`
              : locale === "ru"
                ? `Полная замена ${name} на ERA 365 зависит от тарифов, folio, фискальных устройств и ролей персонала. ERA 365 не обещает совпадение каждой дополнительной функции. На демо проверяются текущий стек, поток e-kassa и e-Qaimə. ${t.eraPrice}`
                : `A full move from ${name} to ERA 365 depends on rates, folio, fiscal devices, and staff roles. ERA 365 does not claim feature-for-feature parity with every add-on. The demo checks the current stack plus the e-kassa and e-Qaimə path. ${t.eraPrice}`,
        },
        {
          heading: t.localTitle,
          body: t.localBody,
        },
      ],
      matrixTitle: t.matrixTitle,
      matrix,
      modules: entity.modules,
      industries: entity.industries,
      faq: faqCompare(entity, locale),
      cta: { demoPath: "/demo", calculatorPath: "/calculator", demoLabel: t.demo, calcLabel: t.calc },
      related: relatedLinks(entity.related, locale),
    },
  };
}

function pageInteg(entity, locale, sortOrder) {
  const t = copy[locale];
  const name = pick(entity.name, locale);
  const pathName = `/integrations/${entity.slug}`;
  const h1 =
    locale === "az"
      ? `${name} inteqrasiyası`
      : locale === "ru"
        ? `Интеграция ${name}`
        : `${name} integration`;
  const flow = pick(entity.flow, locale).replace(/\s*$/, "");
  const spec = pick(entity.spec, locale).replace(/\s*$/, "");
  const lead = `${endSentence(flow)} ${spec}`;
  return {
    cluster: "integrations",
    slug: entity.slug,
    locale,
    status: "PUBLISHED",
    sortOrder,
    metaTitle: `${h1} | ERA 365`,
    metaDescription: lead.slice(0, 158),
    h1,
    lead,
    canonicalPath: pathName,
    content: {
      kicker: t.integKicker,
      sections: [
        {
          heading: t.flowTitle,
          body:
            locale === "az"
              ? `${endSentence(pick(entity.flow, locale))} Bağlantı ${labelList(entity.modules, MODULE_LABEL, locale)} məhsullarında işləyir və sənaye səhifələri ${labelList(entity.industries, INDUSTRY_LABEL, locale)} ilə bağlıdır.`
              : locale === "ru"
                ? `${endSentence(pick(entity.flow, locale))} Связка работает в продуктах ${labelList(entity.modules, MODULE_LABEL, locale)} и связана с отраслевыми страницами ${labelList(entity.industries, INDUSTRY_LABEL, locale)}.`
                : `${endSentence(pick(entity.flow, locale))} The connection runs in ${labelList(entity.modules, MODULE_LABEL, locale)} and links to the ${labelList(entity.industries, INDUSTRY_LABEL, locale)} industry pages.`,
        },
        {
          heading: locale === "az" ? "Spesifikasiya" : locale === "ru" ? "Спецификация" : "Specification",
          body:
            locale === "az"
              ? `${pick(entity.spec, locale)} Təsdiqlənməyən SLA, qiymət və ya «hazırdır» statusu yazılmır. Canlı çağırış üçün endpoint və açar təşkilatın sirr anbarında saxlanır.`
              : locale === "ru"
                ? `${pick(entity.spec, locale)} Неподтверждённые SLA, цены и статус «готово» не публикуются. Для живого вызова endpoint и ключ хранятся в хранилище секретов организации.`
                : `${pick(entity.spec, locale)} Unverified SLAs, prices, and a ready status are not published. A live call keeps the endpoint and key in the organization secret store.`,
        },
        {
          heading: locale === "az" ? "Əməliyyat sərhədi" : locale === "ru" ? "Операционная граница" : "Operating boundary",
          body:
            locale === "az"
              ? `Peyklər bir-birini import etmir. ${name} hadisəsi orkestrator müqaviləsi ilə gedir, şəxsi məlumat MDM-də qalır. ${t.localBody}`
              : locale === "ru"
                ? `Сателлиты не импортируют друг друга. Событие ${name} идёт через контракт оркестратора, персональные данные остаются в MDM. ${t.localBody}`
                : `Satellites do not import each other. A ${name} event travels through the orchestrator contract, and personal data stays in MDM. ${t.localBody}`,
        },
        { heading: t.localTitle, body: t.localBody },
      ],
      flow: pick(entity.flow, locale),
      spec: pick(entity.spec, locale),
      adr: entity.adr,
      modules: entity.modules,
      industries: entity.industries,
      faq: faqInteg(entity, locale),
      cta: { demoPath: "/demo", calculatorPath: "/calculator", demoLabel: t.demo, calcLabel: t.calc },
      related: relatedLinks(entity.related, locale),
    },
  };
}

function pageUse(entity, locale, sortOrder) {
  const t = copy[locale];
  const name = pick(entity.name, locale);
  const pathName = `/use-cases/${entity.slug}`;
  const h1 = name;
  const lead =
    locale === "az"
      ? `${name}: ${pick(entity.workflow, locale)}`
      : locale === "ru"
        ? `${name}: ${pick(entity.workflow, locale)}`
        : `${name}: ${pick(entity.workflow, locale)}`;
  return {
    cluster: "use-cases",
    slug: entity.slug,
    locale,
    status: "PUBLISHED",
    sortOrder,
    metaTitle: `${h1} — ERA 365`,
    metaDescription: lead.slice(0, 158),
    h1,
    lead,
    canonicalPath: pathName,
    content: {
      kicker: t.useKicker,
      sections: [
        {
          heading: t.workflowTitle,
          body:
            locale === "az"
              ? `${name} üçün iş axını: ${pick(entity.workflow, locale)} Hər addım öz məhsulunda qalır, maliyyə sənədi isə Finance Core-a yazılır.`
              : locale === "ru"
                ? `Рабочий процесс для «${name}»: ${pick(entity.workflow, locale)} Каждый шаг остаётся в своём продукте, финансовый документ пишется в Finance Core.`
                : `Workflow for ${name}: ${pick(entity.workflow, locale)} Each step stays in its own product, and the finance document posts to Finance Core.`,
        },
        {
          heading: locale === "az" ? "Hansı məhsullar işləyir" : locale === "ru" ? "Какие продукты работают" : "Which products run the work",
          body:
            locale === "az"
              ? `Bu ssenaridə ${labelList(entity.modules, MODULE_LABEL, locale)} iştirak edir. Sənaye konteksti: ${labelList(entity.industries, INDUSTRY_LABEL, locale)}. Şəxsi məlumat MDM-də qalır; sənaye peyki yalnız globalPersonId saxlayır.`
              : locale === "ru"
                ? `В сценарии участвуют ${labelList(entity.modules, MODULE_LABEL, locale)}. Отраслевой контекст: ${labelList(entity.industries, INDUSTRY_LABEL, locale)}. Персональные данные остаются в MDM; отраслевой сателлит хранит только globalPersonId.`
                : `This scenario uses ${labelList(entity.modules, MODULE_LABEL, locale)}. Industry context: ${labelList(entity.industries, INDUSTRY_LABEL, locale)}. Personal data stays in MDM; the industry satellite keeps only globalPersonId.`,
        },
        {
          heading: locale === "az" ? "Nə vəd olunmur" : locale === "ru" ? "Что не обещается" : "What is not promised",
          body:
            locale === "az"
              ? `Səhifə ${name} üçün hazır şablon deyil. Obyektin növbəsi, fiskal cihazı və heyət rolları demo zamanı yoxlanır. ${t.eraPrice}`
              : locale === "ru"
                ? `Страница не является готовым шаблоном для «${name}». Смена объекта, фискальное устройство и роли персонала проверяются на демо. ${t.eraPrice}`
                : `This page is not a canned template for ${name}. The property shift, fiscal device, and staff roles are checked on the demo. ${t.eraPrice}`,
        },
        { heading: t.localTitle, body: t.localBody },
      ],
      workflow: pick(entity.workflow, locale),
      adr: entity.adr,
      modules: entity.modules,
      industries: entity.industries,
      faq: faqUse(entity, locale),
      cta: { demoPath: "/demo", calculatorPath: "/calculator", demoLabel: t.demo, calcLabel: t.calc },
      related: relatedLinks(entity.related, locale),
    },
  };
}

function sanitizePublicText(value, locale = "en") {
  if (typeof value !== "string") return value;
  const personRef =
    locale === "az"
      ? "şəxs identifikatoru"
      : locale === "ru"
        ? "идентификатор персоны"
        : "person identifier";
  return value
    .replace(/globalPersonId/g, personRef)
    .replace(/\s*\(ADR [^)]+\)/g, "")
    .replace(/\s*\([^)]*ADR[^)]*\)/g, "")
    .replace(/ERA ADRs/g, "ERA product notes")
    .replace(/ADR-lərdir/g, "məhsul sərhədləridir")
    .replace(/ADR-dir/g, "məhsul sərhədidir")
    .replace(/ADR-də qeyd olunub/g, "məhsul qərarında qeyd olunub")
    .replace(/ADR-i üzrə/g, "qaydası üzrə")
    .replace(/ayrıca ADR/g, "ayrıca məhsul sərhədi")
    .replace(/ayrı ADR/g, "ayrı məhsul sərhədi")
    .replace(/отдельные ADR/g, "отдельные границы продукта")
    .replace(/отдельный ADR/g, "отдельная граница продукта")
    .replace(/зафиксирована в ADR/g, "зафиксирована в продуктовом решении")
    .replace(/по ADR экспорта в 1С/g, "по правилу экспорта в 1С")
    .replace(/separate ADRs/g, "separate product boundaries")
    .replace(/a separate ADR/g, "a separate product boundary")
    .replace(/recorded in the ADR/g, "recorded in the product decision")
    .replace(/under the 1C export ADR/g, "under the 1C export rule")
    .replace(/The F&B ADR/g, "The F&B product note")
    .replace(/F&B ADR/g, "F&B product note")
    .replace(/ADR F&B/g, "Документ F&B")
    .replace(/\bADRs\b/g, "product notes")
    .replace(/\bADR\b/g, "product note")
    .replace(/@era\/fiscal/g, "fiscal kit")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function sanitizePublicValue(value, locale = "en") {
  if (typeof value === "string") return sanitizePublicText(value, locale);
  if (Array.isArray(value)) return value.map((item) => sanitizePublicValue(item, locale));
  if (value && typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = sanitizePublicValue(v, locale);
    return out;
  }
  return value;
}

function assertWave(pages) {
  const keys = new Set();
  const byEntity = new Map();
  for (const p of pages) {
    const key = `${p.cluster}|${p.slug}|${p.locale}`;
    if (keys.has(key)) throw new Error(`duplicate ${key}`);
    keys.add(key);
    const ek = `${p.cluster}|${p.slug}`;
    if (!byEntity.has(ek)) byEntity.set(ek, new Set());
    byEntity.get(ek).add(p.locale);
    const publicCopy = { ...p, content: { ...(p.content || {}) } };
    delete publicCopy.content.adr;
    const blob = JSON.stringify(publicCopy);
    if (/TODO|lorem|TBD|\{\{|PLACEHOLDER/i.test(blob)) {
      throw new Error(`placeholder in ${key}`);
    }
    if (/Thin doorway|There is no invented|docs\/adr|\bADR\b|Выдуманн|nazik səhifə/i.test(blob)) {
      throw new Error(`internal note in ${key}`);
    }
    if (p.lead.length < 80 || p.h1.length < 4) throw new Error(`thin copy ${key}`);
    if (/@era\/fiscal/.test(blob)) throw new Error(`internal package name in ${key}`);
    if (/globalPersonId/.test(blob)) throw new Error(`internal field name in ${key}`);
    if ((p.content.related ?? []).some((rel) => !rel.title || rel.title === rel.slug)) {
      throw new Error(`related title missing in ${key}`);
    }
    const bodies = (p.content?.sections ?? []).map((s) => String(s.body ?? ""));
    if (bodies.some((b) => b.trim().length < 120)) throw new Error(`thin section ${key}`);
  }
  for (const [ek, locs] of byEntity) {
    for (const loc of LOCALES) {
      if (!locs.has(loc)) throw new Error(`missing locale ${loc} for ${ek}`);
    }
  }
}

const pages = [];
compare.forEach((e, i) => LOCALES.forEach((loc) => pages.push(pageCompare(e, loc, i + 1))));
integrations.forEach((e, i) => LOCALES.forEach((loc) => pages.push(pageInteg(e, loc, i + 1))));
useCases.forEach((e, i) => LOCALES.forEach((loc) => pages.push(pageUse(e, loc, i + 1))));
for (const page of pages) {
  page.metaTitle = sanitizePublicText(page.metaTitle, page.locale);
  page.metaDescription = sanitizePublicText(page.metaDescription, page.locale);
  page.h1 = sanitizePublicText(page.h1, page.locale);
  page.lead = sanitizePublicText(page.lead, page.locale);
  page.content = sanitizePublicValue(page.content, page.locale);
}
const titleByKey = new Map(pages.map((page) => [`${page.cluster}|${page.slug}|${page.locale}`, page.h1]));
for (const page of pages) {
  for (const rel of page.content.related ?? []) {
    rel.title = titleByKey.get(`${rel.cluster}|${rel.slug}|${page.locale}`) || rel.slug;
  }
}
assertWave(pages);

const payload = {
  seedVersion: SEED_VERSION,
  generatedAt: "2026-12-21",
  counts: {
    compare: compare.length,
    integrations: integrations.length,
    useCases: useCases.length,
    pages: pages.length,
  },
  pages,
};

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, `${JSON.stringify(payload, null, 2)}\n`);
console.log(
  `wrote ${pages.length} pages (${compare.length} compare, ${integrations.length} integrations, ${useCases.length} use-cases) → ${outFile}`,
);
