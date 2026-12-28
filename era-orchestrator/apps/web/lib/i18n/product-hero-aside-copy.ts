import type { Locale } from "@era/i18n-common";

export type ProductHeroAsideCopy = {
  fromPrice: string;
  exclVat: string;
  benefit1: string;
  benefit2: string;
  benefit3: string;
  previewTitle: string;
  previewCaption: string;
  worksWith: string;
  moduleFallback: string;
};

const az: ProductHeroAsideCopy = {
  fromPrice: "{price} ₼-dan / ay",
  exclVat: "ƏDV xaric",
  benefit1: "ERA Core ilə vahid uçot və hadisə axını",
  benefit2: "Modul seçimi — yalnız lazım olanını ödəyin",
  benefit3: "3 ay sınaq, bank kartı tələb olunmur",
  previewTitle: "Platforma və ERA Core",
  previewCaption: "Məhsul interfeysi ERA 365 ekosisteminə qoşulur: sənaye ekranları və maliyyə nüvəsi.",
  worksWith: "Uyğun gəlir",
  moduleFallback: "Modul ERA 365 abunə tərkibinə daxil edilir və ERA Core ilə sinxron işləyir.",
};

const ru: ProductHeroAsideCopy = {
  fromPrice: "от {price} ₼/мес",
  exclVat: "без НДС",
  benefit1: "Единый учёт и поток событий с ERA Core",
  benefit2: "Состав модулей — платите только за нужное",
  benefit3: "3 месяца триала без привязки карты",
  previewTitle: "Платформа и ERA Core",
  previewCaption: "Отраслевой интерфейс связан с экосистемой ERA 365 и финансовым ядром.",
  worksWith: "Работает с",
  moduleFallback: "Модуль входит в подписку ERA 365 и синхронизируется с ERA Core.",
};

const en: ProductHeroAsideCopy = {
  fromPrice: "From {price} ₼/mo",
  exclVat: "excl. VAT",
  benefit1: "Unified accounting and event flow with ERA Core",
  benefit2: "Modular composition — pay only for what you use",
  benefit3: "3-month trial, no credit card required",
  previewTitle: "Platform & ERA Core",
  previewCaption: "Industry UI connects to the ERA 365 ecosystem and financial core.",
  worksWith: "Works with",
  moduleFallback: "Module is billed on your ERA 365 subscription and stays in sync with ERA Core.",
};

const MAP: Record<Locale, ProductHeroAsideCopy> = { az, ru, en };

export function getProductHeroAsideCopy(locale: Locale): ProductHeroAsideCopy {
  return MAP[locale] ?? az;
}

export function productModuleGroupTitles(locale: Locale): {
  base: string;
  extended: string;
  default: string;
} {
  if (locale === "ru") {
    return {
      base: "Базовые финансовые модули",
      extended: "Расширенные и премиум",
      default: "Модули",
    };
  }
  if (locale === "en") {
    return {
      base: "Base financial modules",
      extended: "Extended & premium",
      default: "Modules",
    };
  }
  return {
    base: "Əsas maliyyə modulları",
    extended: "Genişləndirilmiş və premium",
    default: "Modullar",
  };
}