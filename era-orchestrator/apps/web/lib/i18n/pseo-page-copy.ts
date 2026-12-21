import type { Locale } from "@era/i18n-common";
import type { PseoCluster } from "../site/pseo-types";

export type PseoPageCopy = {
  compareTitle: string;
  compareIntro: string;
  integrationsTitle: string;
  integrationsIntro: string;
  useCasesTitle: string;
  useCasesIntro: string;
  matrixCapability: string;
  matrixCompetitor: string;
  matrixEra: string;
  competitorPricing: string;
  modules: string;
  industries: string;
  faq: string;
  related: string;
  empty: string;
  breadcrumbHome: string;
  clusterLabel: Record<PseoCluster, string>;
  moduleLabel: Record<string, string>;
  industryLabel: Record<string, string>;
};

const az: PseoPageCopy = {
  compareTitle: "Müqayisə",
  compareIntro: "ERA 365 və bazardakı məhsullar — yalnız yoxlanıla bilən faktlar.",
  integrationsTitle: "İnteqrasiyalar",
  integrationsIntro: "Avadanlıq və xidmət bağlantıları: e-kassa, laboratoriya, OTA, e-Qaimə.",
  useCasesTitle: "Ssenarilər",
  useCasesIntro: "Otel, klinika, F&B, pərakəndə və maliyyə üçün B2B iş axınları.",
  matrixCapability: "İmkan",
  matrixCompetitor: "Müqayisə olunan məhsul",
  matrixEra: "ERA 365",
  competitorPricing: "Rəqib qiyməti",
  modules: "ERA 365 məhsulları",
  industries: "Sənayelər",
  faq: "Suallar",
  related: "Əlaqəli səhifələr",
  empty: "Bu bölmədə dərc olunmuş səhifə yoxdur.",
  breadcrumbHome: "Ana səhifə",
  clusterLabel: {
    compare: "Müqayisə",
    integrations: "İnteqrasiyalar",
    "use-cases": "Ssenarilər",
  },
  moduleLabel: {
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
    auto: "Avtoservis",
  },
  industryLabel: {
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
};

const ru: PseoPageCopy = {
  compareTitle: "Сравнение",
  compareIntro: "ERA 365 и продукты рынка — только проверяемые факты.",
  integrationsTitle: "Интеграции",
  integrationsIntro: "Оборудование и сервисы: e-kassa, лаборатория, OTA, e-Qaimə.",
  useCasesTitle: "Сценарии",
  useCasesIntro: "B2B-процессы для отеля, клиники, F&B, розницы и финансов.",
  matrixCapability: "Возможность",
  matrixCompetitor: "Сравниваемый продукт",
  matrixEra: "ERA 365",
  competitorPricing: "Цена конкурента",
  modules: "Продукты ERA 365",
  industries: "Отрасли",
  faq: "Вопросы",
  related: "Связанные страницы",
  empty: "В этом разделе нет опубликованных страниц.",
  breadcrumbHome: "Главная",
  clusterLabel: {
    compare: "Сравнение",
    integrations: "Интеграции",
    "use-cases": "Сценарии",
  },
  moduleLabel: {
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
    auto: "Автосервис",
  },
  industryLabel: {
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
};

const en: PseoPageCopy = {
  compareTitle: "Compare",
  compareIntro: "ERA 365 and market products — verifiable facts only.",
  integrationsTitle: "Integrations",
  integrationsIntro: "Equipment and services: e-kassa, laboratory, OTA, e-Qaimə.",
  useCasesTitle: "Use cases",
  useCasesIntro: "B2B workflows for hotels, clinics, F&B, retail, and finance.",
  matrixCapability: "Capability",
  matrixCompetitor: "Compared product",
  matrixEra: "ERA 365",
  competitorPricing: "Competitor price",
  modules: "ERA 365 products",
  industries: "Industries",
  faq: "FAQ",
  related: "Related pages",
  empty: "No published pages in this section.",
  breadcrumbHome: "Home",
  clusterLabel: {
    compare: "Compare",
    integrations: "Integrations",
    "use-cases": "Use cases",
  },
  moduleLabel: {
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
    auto: "Auto service",
  },
  industryLabel: {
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

export function getPseoPageCopy(locale: Locale): PseoPageCopy {
  if (locale === "ru") return ru;
  if (locale === "en") return en;
  return az;
}

export function pseoIndexCopy(locale: Locale, cluster: PseoCluster) {
  const copy = getPseoPageCopy(locale);
  if (cluster === "compare") return { title: copy.compareTitle, intro: copy.compareIntro };
  if (cluster === "integrations") {
    return { title: copy.integrationsTitle, intro: copy.integrationsIntro };
  }
  return { title: copy.useCasesTitle, intro: copy.useCasesIntro };
}
