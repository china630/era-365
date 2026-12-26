"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Locale } from "@era/i18n-common";
import { pseoIndexCopy } from "../../lib/i18n/pseo-page-copy";
import { siteLocalePath } from "../../lib/site/locale-path";
import {
  plainLanguageUseCaseText,
  useCaseIndustryFromSlug,
} from "../../lib/site/use-case-plain-language";
import type { PublicPseoSummary } from "../../lib/site/pseo-types";

const FILTER_LABELS = {
  az: {
    all: "Hamısı",
    hospitality: "Qonaqpərvərlik",
    health: "Sağlamlıq",
    trade: "Ticarət",
    transport: "Nəqliyyat",
    construction: "Tikinti",
    finance: "Maliyyə",
    business: "Biznes",
  },
  ru: {
    all: "Все",
    hospitality: "Гостеприимство",
    health: "Здоровье",
    trade: "Торговля",
    transport: "Транспорт",
    construction: "Строительство",
    finance: "Финансы",
    business: "Бизнес",
  },
  en: {
    all: "All",
    hospitality: "Hospitality",
    health: "Healthcare",
    trade: "Trade",
    transport: "Transport",
    construction: "Construction",
    finance: "Finance",
    business: "Business",
  },
} as const;

export function UseCasesHubView({
  locale,
  items,
}: {
  locale: Locale;
  items: PublicPseoSummary[];
}) {
  const index = pseoIndexCopy(locale, "use-cases");
  const labels = FILTER_LABELS[locale] ?? FILTER_LABELS.az;
  const [filter, setFilter] = useState<string>("all");

  const filtered = useMemo(() => {
    if (filter === "all") return items;
    return items.filter((i) => useCaseIndustryFromSlug(i.slug, i.h1) === filter);
  }, [filter, items]);

  return (
    <div>
      <h1 className="m-0 text-3xl font-bold text-[#34495E]">{index.title}</h1>
      <p className="mt-3 max-w-3xl text-base text-[#5A6A75]">{index.intro}</p>

      <div className="mt-6 flex flex-wrap gap-2">
        {(Object.keys(labels) as Array<keyof typeof labels>).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key === "all" ? "all" : key)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
              (key === "all" ? filter === "all" : filter === key)
                ? "border-[#2980B9] bg-[#EBF5FB] text-[#2471A3]"
                : "border-[#D5DADF] bg-white text-[#5A6A75]"
            }`}
          >
            {labels[key]}
          </button>
        ))}
      </div>

      <ul className="mt-8 grid list-none gap-4 p-0 md:grid-cols-2">
        {filtered.map((item) => {
          const lead = plainLanguageUseCaseText(item.lead, locale);
          return (
            <li key={item.slug} className="rounded-2xl border border-[#D5DADF] bg-white p-5">
              <Link
                href={siteLocalePath(locale, item.canonicalPath)}
                className="text-lg font-semibold text-[#34495E] no-underline hover:text-[#2980B9]"
              >
                {plainLanguageUseCaseText(item.h1, locale)}
              </Link>
              <p className="mt-2 line-clamp-4 text-sm leading-relaxed text-[#5A6A75]">{lead}</p>
              <p className="mt-3 m-0 text-xs font-medium text-[#2980B9]">
                {locale === "ru" ? "Проблема → стек ERA → результат" : locale === "en" ? "Problem → ERA stack → outcome" : "Problem → ERA modul steki → nəticə"}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}