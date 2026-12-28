import type { PublicPseoSummary } from "./pseo-types";

export type CompareSectorId =
  | "hotels"
  | "clinics"
  | "finance"
  | "crm"
  | "fnb"
  | "trade"
  | "construction";

const SECTOR_LABELS = {
  az: {
    hotels: "Otellər",
    clinics: "Klinikalar",
    finance: "Maliyyə",
    crm: "CRM",
    fnb: "F&B",
    trade: "Ticarət",
    construction: "Tikinti",
  },
  ru: {
    hotels: "Отели",
    clinics: "Клиники",
    finance: "Финансы",
    crm: "CRM",
    fnb: "F&B",
    trade: "Торговля",
    construction: "Строительство",
  },
  en: {
    hotels: "Hotels",
    clinics: "Clinics",
    finance: "Finance",
    crm: "CRM",
    fnb: "F&B",
    trade: "Trade",
    construction: "Construction",
  },
} as const;

export function compareSectorLabels(locale: string) {
  if (locale === "ru") return SECTOR_LABELS.ru;
  if (locale === "en") return SECTOR_LABELS.en;
  return SECTOR_LABELS.az;
}

/** Heuristic sector classifier for compare slugs (wave-1 seed). */
export function compareSectorForSlug(slug: string, h1: string): CompareSectorId {
  const s = `${slug} ${h1}`.toLowerCase();
  if (/clinic|med|sanat|elektra.*well|hms/.test(s)) return "clinics";
  if (/bank|leasing|bokt|finance|1c|mikro/.test(s)) return "finance";
  if (/crm|bitrix|amo/.test(s)) return "crm";
  if (/fnb|pos|restaurant|iiko|rkeeper/.test(s)) return "fnb";
  if (/retail|wholesale|trade|shop/.test(s)) return "trade";
  if (/construction|tikinti|project/.test(s)) return "construction";
  return "hotels";
}

export function filterCompareBySector(
  items: PublicPseoSummary[],
  sector: CompareSectorId | "all",
): PublicPseoSummary[] {
  if (sector === "all") return items;
  return items.filter((i) => compareSectorForSlug(i.slug, i.h1) === sector);
}