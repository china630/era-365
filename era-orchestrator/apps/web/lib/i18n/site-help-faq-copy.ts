import type { Locale } from "@era/i18n-common";

export type FaqGroupId =
  | "general"
  | "billing"
  | "security"
  | "hotels"
  | "clinics"
  | "finance"
  | "construction";

export type SiteHelpFaqItem = { id: string; group: FaqGroupId; question: string; answer: string };

export type SiteHelpFaqCopy = {
  groups: Record<FaqGroupId, string>;
  items: SiteHelpFaqItem[];
};

const az: SiteHelpFaqCopy = {
  groups: {
    general: "Ümumi",
    billing: "Ödəniş və ƏDV",
    security: "Təhlükəsizlik və məlumat",
    hotels: "Otellər və sanatoriyalar",
    clinics: "Klinikalar",
    finance: "Maliyyə / ERA Core",
    construction: "Tikinti və ticarət",
  },
  items: [
    {
      id: "what-is-era",
      group: "general",
      question: "ERA 365 nədir?",
      answer:
        "ERA 365 — ERA Core maliyyə nüvəsi, sənaye məhsulları (otel, klinika, F&B, retail və s.) və platforma modulları olan B2B bulud ekosistemidir. İdarəetmə planı app.era-365.online ünərində işləyir.",
    },
    {
      id: "who-for",
      group: "general",
      question: "Kimlər üçün nəzərdə tutulub?",
      answer:
        "Yalnız hüquqi şəxslər və fərdi sahibkarlar (B2B). Fərdi istehlakçı məqsədləri üçün deyil.",
    },
    {
      id: "trial",
      group: "general",
      question: "Sınaq dövrü necə işləyir?",
      answer:
        "ERA Core və uyğun sənaye əsas girişləri üzrə 3 ay 0 AZN (bank kartı tələb olunmur). Premium modullar və istehsalat Bank CBS sınaq siyahısına daxil deyil.",
    },
    {
      id: "languages",
      group: "general",
      question: "Hansı dillərdə mövcuddur?",
      answer: "İctimai sayt və məhsul interfeysləri az, ru və en dillərini dəstəkləyir.",
    },
    {
      id: "prices-vat",
      group: "billing",
      question: "Qiymətlər ƏDV daxildirmi?",
      answer:
        "Xeyr. Saytda və tarif cədvəllərində bütün qiymətlər ƏDV xaric (ƏDV-siz) göstərilir. ƏDV qanunvericiliyə uyğun hesab-fakturada ayrıca göstərilir.",
    },
    {
      id: "billing-cycle",
      group: "billing",
      question: "Hesablaşma dövrü nə vaxt bağlanır?",
      answer:
        "Aylıq limitlər və metrlər hər təqvim ayının 1-də Bakı vaxtı (Asia/Baku) ilə yekunlaşdırılır.",
    },
    {
      id: "payment-methods",
      group: "billing",
      question: "Ödəniş üsulları",
      answer: "Bank köçürməsi və nağdsız ödəniş. Hesab-faktura üzrə ödəniş 5 iş günü ərzində edilməlidir.",
    },
    {
      id: "cancel",
      group: "billing",
      question: "Abunəliyi necə ləğv etmək olar?",
      answer:
        "Kabinetdə növbəti dövrün uzadılmasını söndürün və ya yazılı müraciət göndərin. Cari ödənilmiş dövrün sonunadək giriş aktiv qalır.",
    },
    {
      id: "data-ownership",
      group: "security",
      question: "Məlumatların sahibi kimdir?",
      answer:
        "Platformaya yüklənən biznes məlumatları tam şəkildə Müştərinin mülkiyyətində qalır. Operator məlumatları satmır.",
    },
    {
      id: "pii",
      group: "security",
      question: "Şəxsi məlumatlar",
      answer:
        "Şəxs məlumatları «Fərdi məlumatlar haqqında» Qanuna uyğun emal olunur. Pasiyent/qonaq razılıqları Müştərinin məsuliyyətidir.",
    },
    {
      id: "export-data",
      group: "security",
      question: "Xitamdan sonra məlumat ixracı",
      answer:
        "Abunəlik bitdikdən sonra 30 təqvim günü ərzində standart formatlarda ixrac edə bilərsiniz.",
    },
    {
      id: "hotel-pms",
      group: "hotels",
      question: "Hotel PMS nə əhatə edir?",
      answer:
        "Rezervasiya, gecələr, otaq statusları, POS inteqrasiyası və ERA Core-a maliyyə hadisələri. Sanatoriya ssenariləri üçün klinika modulları ilə birləşir.",
    },
    {
      id: "channel",
      group: "hotels",
      question: "OTA və Channel Manager",
      answer:
        "OTA inteqrasiyaları Channex və ya daxili kanallarla; konfiqurasiya obyekt üzrə razılaşdırılır.",
    },
    {
      id: "clinic-emr",
      group: "clinics",
      question: "Klinika modulu",
      answer:
        "Qəbullaşdırma, EMR, prosedurlar və billing klinika əməliyyatları üçün; maliyyə uçotu ERA Core-da.",
    },
    {
      id: "lab",
      group: "clinics",
      question: "Laboratoriya və cihazlar",
      answer: "LIS inteqrasiyaları və cihaz qoşulması pilot mərhələlərdə mövcuddur; scope müqavilədə dəqiqləşir.",
    },
    {
      id: "era-core-modules",
      group: "finance",
      question: "ERA Core modulları",
      answer:
        "GL, sənədlər, anbar, kassa/bank, HR/maaş, əsas vəsaitlər, istehsalat, vergi və konsolidasiya modulları ayrıca tariflənir.",
    },
    {
      id: "bank-pilot",
      group: "finance",
      question: "Bank CBS",
      answer:
        "Bank CBS Sandbox/Pilot — qiymətləndirmə konturu. İstehsalat bank konturu fərdi təklif ilə verilir.",
    },
    {
      id: "construction",
      group: "construction",
      question: "Tikinti və ticarət",
      answer:
        "Tikinti, topdansatış və retail modulları sənaye əməliyyatlarını aparır; sənəd və anbar axınları ERA Core ilə sinxrondadır.",
    },
    {
      id: "support",
      group: "general",
      question: "Dəstəkə necə müraciət etmək olar?",
      answer: "chingiz@era-365.online və ya +994 77 350 70 70. Hüquqi bildirişlər: legal@era-365.online.",
    },
  ],
};

const ru: SiteHelpFaqCopy = {
  groups: {
    general: "Общие",
    billing: "Оплата и НДС",
    security: "Безопасность и данные",
    hotels: "Отели и санатории",
    clinics: "Клиники",
    finance: "Финансы / ERA Core",
    construction: "Строительство и торговля",
  },
  items: [
    {
      id: "what-is-era",
      group: "general",
      question: "Что такое ERA 365?",
      answer:
        "ERA 365 — B2B-облако: ядро ERA Core, отраслевые продукты (отель, клиника, F&B, retail и др.) и платформенные модули. Панель управления — app.era-365.online.",
    },
    {
      id: "who-for",
      group: "general",
      question: "Для кого предназначена?",
      answer: "Только для юрлиц и ИП (B2B). Не для личного потребительского использования.",
    },
    {
      id: "trial",
      group: "general",
      question: "Как работает пробный период?",
      answer:
        "3 месяца 0 AZN для ERA Core и базового доступа к подходящим отраслевым продуктам без карты. Премиум-модули и промышленный Bank CBS в триал не входят.",
    },
    {
      id: "languages",
      group: "general",
      question: "На каких языках?",
      answer: "Публичный сайт и интерфейсы — az, ru, en.",
    },
    {
      id: "prices-vat",
      group: "billing",
      question: "Цены с НДС?",
      answer:
        "Нет. Все цены на сайте и в тарифах указаны без НДС (ƏDV xaric). НДС выделяется в счёте при необходимости.",
    },
    {
      id: "billing-cycle",
      group: "billing",
      question: "Когда закрывается биллинговый период?",
      answer: "1-го числа каждого месяца по времени Баку (Asia/Baku).",
    },
    {
      id: "payment-methods",
      group: "billing",
      question: "Способы оплаты",
      answer: "Банковский перевод и безналичная оплата в течение 5 рабочих дней по счёту.",
    },
    {
      id: "cancel",
      group: "billing",
      question: "Как отменить подписку?",
      answer:
        "Отключите продление в кабинете или напишите нам. Доступ сохраняется до конца оплаченного периода.",
    },
    {
      id: "data-ownership",
      group: "security",
      question: "Кому принадлежат данные?",
      answer: "Данные клиента остаются собственностью клиента. Мы не продаём данные.",
    },
    {
      id: "pii",
      group: "security",
      question: "Персональные данные",
      answer:
        "Обработка по закону «О персональных данных». Согласия гостей/пациентов обеспечивает клиент.",
    },
    {
      id: "export-data",
      group: "security",
      question: "Экспорт после закрытия",
      answer: "30 календарных дней на экспорт в стандартных форматах платформы.",
    },
    {
      id: "hotel-pms",
      group: "hotels",
      question: "Что входит в Hotel PMS?",
      answer:
        "Бронирования, номерной фонд, POS, финансовые события в ERA Core; санатории комбинируют с клиникой.",
    },
    {
      id: "channel",
      group: "hotels",
      question: "OTA и Channel Manager",
      answer: "Интеграции через Channex или встроенные каналы — по конфигурации объекта.",
    },
    {
      id: "clinic-emr",
      group: "clinics",
      question: "Клинический контур",
      answer: "Запись, EMR, процедуры и биллинг клиники; учёт — в ERA Core.",
    },
    {
      id: "lab",
      group: "clinics",
      question: "Лаборатория",
      answer: "LIS и оборудование — в пилотных внедрениях, объём фиксируется в договоре.",
    },
    {
      id: "era-core-modules",
      group: "finance",
      question: "Модули ERA Core",
      answer:
        "GL, документы, склад, касса/банк, HR, ОС, производство, налоги и консолидация тарифицируются отдельно.",
    },
    {
      id: "bank-pilot",
      group: "finance",
      question: "Bank CBS",
      answer: "Sandbox/Pilot — для оценки. Production — отдельное коммерческое предложение.",
    },
    {
      id: "construction",
      group: "construction",
      question: "Строительство и торговля",
      answer: "Отраслевые операции в своих модулях, документы и склад синхронизированы с ERA Core.",
    },
    {
      id: "support",
      group: "general",
      question: "Как связаться с поддержкой?",
      answer: "chingiz@era-365.online, +994 77 350 70 70. Юридические уведомления: legal@era-365.online.",
    },
  ],
};

const en: SiteHelpFaqCopy = {
  groups: {
    general: "General",
    billing: "Billing & VAT",
    security: "Security & data",
    hotels: "Hotels & sanatoriums",
    clinics: "Clinics",
    finance: "Finance / ERA Core",
    construction: "Construction & trade",
  },
  items: [
    {
      id: "what-is-era",
      group: "general",
      question: "What is ERA 365?",
      answer:
        "ERA 365 is a B2B cloud ecosystem: ERA Core finance, industry products (hotel, clinic, F&B, retail, etc.) and platform modules. Control plane at app.era-365.online.",
    },
    {
      id: "who-for",
      group: "general",
      question: "Who is it for?",
      answer: "Legal entities and individual entrepreneurs (B2B) only — not personal consumer use.",
    },
    {
      id: "trial",
      group: "general",
      question: "How does the trial work?",
      answer:
        "3 months at 0 AZN for ERA Core and eligible industry base access, no credit card. Premium add-ons and production Banking CBS are excluded.",
    },
    {
      id: "languages",
      group: "general",
      question: "Which languages?",
      answer: "Public site and product UIs support Azerbaijani, Russian, and English.",
    },
    {
      id: "prices-vat",
      group: "billing",
      question: "Are prices including VAT?",
      answer:
        "No. All website and schedule prices are excluding VAT (ƏDV). VAT is itemized on invoices when applicable.",
    },
    {
      id: "billing-cycle",
      group: "billing",
      question: "When does the billing period close?",
      answer: "On the 1st of each calendar month in Baku time (Asia/Baku).",
    },
    {
      id: "payment-methods",
      group: "billing",
      question: "Payment methods",
      answer: "Bank transfer and non-cash payment within 5 business days of invoice.",
    },
    {
      id: "cancel",
      group: "billing",
      question: "How to cancel?",
      answer: "Turn off renewal in the dashboard or contact us. Access stays active through the paid period.",
    },
    {
      id: "data-ownership",
      group: "security",
      question: "Who owns the data?",
      answer: "Customer data remains the customer's property. We do not sell data.",
    },
    {
      id: "pii",
      group: "security",
      question: "Personal data",
      answer: "Processed under Azerbaijan's personal data law; guest/patient consents are the customer's duty.",
    },
    {
      id: "export-data",
      group: "security",
      question: "Export after termination",
      answer: "30 calendar days to export in the platform's standard formats.",
    },
    {
      id: "hotel-pms",
      group: "hotels",
      question: "What does Hotel PMS cover?",
      answer: "Reservations, rooms, POS hooks, and finance events into ERA Core; sanatoriums pair with clinic modules.",
    },
    {
      id: "channel",
      group: "hotels",
      question: "OTA & channel manager",
      answer: "Integrations via Channex or built-in channels — configured per property.",
    },
    {
      id: "clinic-emr",
      group: "clinics",
      question: "Clinic module",
      answer: "Scheduling, EMR, procedures, and clinic billing; accounting lives in ERA Core.",
    },
    {
      id: "lab",
      group: "clinics",
      question: "Laboratory",
      answer: "LIS and devices are available in pilot rollouts; scope is fixed in the contract.",
    },
    {
      id: "era-core-modules",
      group: "finance",
      question: "ERA Core modules",
      answer:
        "GL, documents, inventory, cash/bank, HR, fixed assets, manufacturing, tax, and consolidation are priced separately.",
    },
    {
      id: "bank-pilot",
      group: "finance",
      question: "Banking CBS",
      answer: "Sandbox/Pilot is for evaluation. Production banking requires a custom quote.",
    },
    {
      id: "construction",
      group: "construction",
      question: "Construction & trade",
      answer: "Industry ops stay in vertical modules; documents and stock sync with ERA Core.",
    },
    {
      id: "support",
      group: "general",
      question: "How to reach support?",
      answer: "chingiz@era-365.online or +994 77 350 70 70. Legal notices: legal@era-365.online.",
    },
  ],
};

const MAP: Record<Locale, SiteHelpFaqCopy> = { az, ru, en };

export function getSiteHelpFaqCopy(locale: Locale): SiteHelpFaqCopy {
  return MAP[locale] ?? az;
}