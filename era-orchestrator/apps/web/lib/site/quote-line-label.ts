import type { Locale } from "@era/i18n-common";
import type { QuoteLine } from "../pricing/quote-calculator";
import type { PublicPricingResponse } from "../public-pricing-types";
import type { SiteCatalogResponse } from "./site-catalog-types";

const KIND_LABEL: Record<
  string,
  { az: string; ru: string; en: string }
> = {
  foundation: { az: "ERA Core", ru: "ERA Core", en: "ERA Core" },
  clinicRooms: {
    az: "Klinika kabinetləri",
    ru: "Кабинеты клиники",
    en: "Clinic rooms",
  },
  clinicBeds: {
    az: "Stasionar çarpayıları",
    ru: "Койки стационара",
    en: "Inpatient beds",
  },
  workforce: {
    az: "Workforce yerləri",
    ru: "Места Workforce",
    en: "Workforce seats",
  },
  erpLogins: {
    az: "Əlavə ERP girişi",
    ru: "Дополнительный вход ERP",
    en: "Extra ERP login",
  },
  legal: {
    az: "Əlavə hüquqi şəxs",
    ru: "Дополнительное юрлицо",
    en: "Extra legal entity",
  },
  documents: {
    az: "Sənəd paketi",
    ru: "Пакет документов",
    en: "Document pack",
  },
  ocr: { az: "OCR səhifələri", ru: "Страницы OCR", en: "OCR pages" },
  storage: { az: "Saxlama", ru: "Хранение", en: "Storage" },
  whatsapp: { az: "WhatsApp", ru: "WhatsApp", en: "WhatsApp" },
  sms: { az: "SMS", ru: "SMS", en: "SMS" },
  acquiring: { az: "Ekvayrinq", ru: "Эквайринг", en: "Acquiring" },
  tradeBuyers: {
    az: "Ticarət krediti alıcıları",
    ru: "Покупатели торгового кредита",
    en: "Trade-credit buyers",
  },
  tradeEnrich: {
    az: "Ticarət krediti zənginləşdirmə",
    ru: "Обогащение торгового кредита",
    en: "Trade-credit enrichment",
  },
};

const CAPACITY_LABEL: Record<string, { az: string; ru: string; en: string }> = {
  industry_hotel_pms: { az: "Əlavə nömrə", ru: "Доп. номер", en: "Extra room" },
  industry_fnb_pos: { az: "Əlavə POS", ru: "Доп. POS", en: "Extra POS" },
  industry_retail: { az: "Əlavə kassa", ru: "Доп. касса", en: "Extra register" },
  industry_auto_service: { az: "Əlavə post", ru: "Доп. пост", en: "Extra bay" },
  industry_logistics: {
    az: "Əlavə nəqliyyat",
    ru: "Доп. ТС",
    en: "Extra vehicle",
  },
  industry_construction: {
    az: "Əlavə obyekt",
    ru: "Доп. объект",
    en: "Extra site",
  },
  industry_wholesale: { az: "Əlavə anbar", ru: "Доп. склад", en: "Extra warehouse" },
  industry_clinic: { az: "Əlavə kabinet", ru: "Доп. кабинет", en: "Extra room" },
  industry_banking: { az: "Əlavə filial", ru: "Доп. филиал", en: "Extra branch" },
};

function looksLikeRawId(value: string): boolean {
  return (
    /^(foundation|cap:|module:|bundle:|once:)/.test(value) ||
    value.includes("cap:") ||
    /^[a-z0-9]+(_[a-z0-9]+)+$/.test(value)
  );
}

function satelliteName(
  catalog: SiteCatalogResponse | undefined,
  satelliteKey: string | undefined,
): string {
  if (!catalog || !satelliteKey) return "";
  return catalog.satellites.find((s) => s.satelliteKey === satelliteKey)?.name?.trim() ?? "";
}

function moduleName(
  catalog: SiteCatalogResponse | undefined,
  pricing: PublicPricingResponse | undefined,
  moduleKey: string | undefined,
): string {
  if (!moduleKey) return "";
  if (catalog) {
    for (const sat of catalog.satellites) {
      const hit = sat.modules?.find((m) => m.key === moduleKey);
      if (hit?.name?.trim()) return hit.name.trim();
    }
  }
  const priced = pricing?.pricingModules?.find((m) => m.key === moduleKey);
  return priced?.name?.trim() ?? "";
}

/** Human-readable quote line title. Never returns raw `foundation` / `cap:*` ids. */
export function quoteLineLabel(
  line: QuoteLine,
  locale: Locale,
  catalog?: SiteCatalogResponse,
  pricing?: PublicPricingResponse,
): string {
  const named = line.name?.trim();
  if (named && !looksLikeRawId(named)) return named;

  if (line.kind === "capacity" || line.id.startsWith("cap:")) {
    const key = line.key || line.id.replace(/^cap:/, "");
    const extra = CAPACITY_LABEL[key]?.[locale];
    const sat = satelliteName(catalog, key);
    if (extra && sat) return `${sat}: ${extra}`;
    if (extra) return extra;
    if (sat) return sat;
  }

  if (line.kind === "module" || line.kind === "oneShot" || line.id.startsWith("module:")) {
    const key = line.key || line.id.replace(/^(module:|once:)/, "");
    const fromCatalog = moduleName(catalog, pricing, key);
    if (fromCatalog) return fromCatalog;
  }

  const kindLabel = KIND_LABEL[line.kind]?.[locale] ?? KIND_LABEL[line.id]?.[locale];
  if (kindLabel) return kindLabel;

  if (named) return named;
  return KIND_LABEL.foundation[locale];
}
