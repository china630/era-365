import type { Locale } from "@era/i18n-common";

export type PartnersClientsCopy = {
  title: string;
  lead: string;
  clients: Array<{
    name: string;
    href: string;
    siteLabel: string;
    description: string;
  }>;
};

const az: PartnersClientsCopy = {
  title: "Müştərilər və tərəfdaşlar",
  lead: "ERA 365-i seçən obyektlər və biznes tərəfdaşları — real əməliyyat ssenarilərindən.",
  clients: [
    {
      name: "Nafta Sanatorium Hotel",
      href: "https://nafta.az",
      siteLabel: "nafta.az",
      description: "Sanatoriya-otel və wellness: qonaqlıq, müalicə proqramları və əməliyyatlar bir platformada.",
    },
    {
      name: "Eurostar Group",
      href: "https://evrostar.az",
      siteLabel: "evrostar.az",
      description:
        "Korporativ biznes üçün autsorsinq üzrə təmizlik və xidmət şirkətləri qrupu — regional əməkdaşlıq.",
    },
  ],
};

const ru: PartnersClientsCopy = {
  title: "Клиенты и партнёры",
  lead: "Объекты и бизнес-партнёры, которые выбрали ERA 365 — из реальных операционных сценариев.",
  clients: [
    {
      name: "Nafta Sanatorium Hotel",
      href: "https://nafta.az",
      siteLabel: "nafta.az",
      description: "Санаторий-отель и wellness: проживание, лечебные программы и операции в одной платформе.",
    },
    {
      name: "Eurostar Group",
      href: "https://evrostar.az",
      siteLabel: "evrostar.az",
      description:
        "Группа компаний по аутсорсингу корпоративной уборки и сервиса — региональное партнёрство.",
    },
  ],
};

const en: PartnersClientsCopy = {
  title: "Clients & partners",
  lead: "Properties and business partners running on ERA 365 — drawn from live operational scenarios.",
  clients: [
    {
      name: "Nafta Sanatorium Hotel",
      href: "https://nafta.az",
      siteLabel: "nafta.az",
      description: "Sanatorium hotel and wellness: stays, treatment programmes, and operations on one platform.",
    },
    {
      name: "Eurostar Group",
      href: "https://evrostar.az",
      siteLabel: "evrostar.az",
      description:
        "A group of companies providing outsourced corporate cleaning and facility services — regional partnership.",
    },
  ],
};

const MAP: Record<Locale, PartnersClientsCopy> = { az, ru, en };

export function getPartnersClientsCopy(locale: Locale): PartnersClientsCopy {
  return MAP[locale] ?? az;
}