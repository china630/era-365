"use client";

import Link from "next/link";
import type { Locale } from "@era/i18n-common";
import { PRIMARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import type { SiteCatalogResponse } from "../../lib/site/site-catalog-types";
import type { PublicPricingResponse } from "../../lib/public-pricing-types";
import { satelliteGateAccessLabel } from "../../lib/site/satellite-gate-price";
import { calcWizardHref } from "../../lib/site/calc-wizard-href";
import { siteLocalePath } from "../../lib/site/locale-path";

export function PricingSummaryTable({
  locale,
  catalog,
  snapshot,
}: {
  locale: Locale;
  catalog: SiteCatalogResponse;
  snapshot: PublicPricingResponse;
}) {
  const copy =
    locale === "ru"
      ? {
          title: "Краткий прайс по продуктам",
          vat: "Цены без НДС (ƏDV xaric)",
          colProduct: "Продукт",
          colBest: "Кому подходит",
          colPrice: "База",
          colCta: "Действие",
          cta: "Рассчитать",
          bestFallback: "B2B, Азербайджан",
        }
      : locale === "en"
        ? {
            title: "Product pricing summary",
            vat: "Prices exclude VAT (ƏDV)",
            colProduct: "Product",
            colBest: "Best for",
            colPrice: "Base price",
            colCta: "Action",
            cta: "Calculate",
            bestFallback: "B2B operators in Azerbaijan",
          }
        : {
            title: "Məhsul üzrə qısa qiymət",
            vat: "Qiymətlər ƏDV xaric",
            colProduct: "Məhsul",
            colBest: "Kim üçün",
            colPrice: "Baza qiyməti",
            colCta: "Əməliyyat",
            cta: "Hesabla",
            bestFallback: "Azərbaycan B2B biznesi",
          };

  const rows = catalog.satellites
    .map((s) => {
      const price = satelliteGateAccessLabel(snapshot, s.satelliteKey, locale);
      if (!price) return null;
      const best = (s.audience ?? s.tagline ?? s.summary ?? copy.bestFallback).trim();
      return {
        slug: s.publicSlug,
        name: s.name,
        best: best.length > 90 ? `${best.slice(0, 87)}…` : best,
        price,
        calc: calcWizardHref(locale, { mode: "build", product: s.publicSlug }),
      };
    })
    .filter(Boolean) as Array<{
    slug: string;
    name: string;
    best: string;
    price: string;
    calc: string;
  }>;

  return (
    <section className="mb-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="m-0 text-xl font-bold text-[#34495E]">{copy.title}</h2>
        <p className="m-0 text-sm font-medium text-[#5A6A75]">{copy.vat}</p>
      </div>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-[#D5DADF] bg-white">
        <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#EBEDF0] bg-[#F7F9FA] text-[#34495E]">
              <th className="px-4 py-3 font-semibold">{copy.colProduct}</th>
              <th className="px-4 py-3 font-semibold">{copy.colBest}</th>
              <th className="px-4 py-3 font-semibold">{copy.colPrice}</th>
              <th className="px-4 py-3 font-semibold">{copy.colCta}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.slug} className="border-b border-[#EBEDF0] last:border-0">
                <td className="px-4 py-3 font-medium">
                  <Link
                    href={siteLocalePath(locale, `/satellites/${row.slug}`)}
                    className="text-[#2980B9] no-underline hover:text-[#2471A3]"
                  >
                    {row.name}
                  </Link>
                </td>
                <td className="px-4 py-3 text-[#5A6A75]">{row.best}</td>
                <td className="px-4 py-3 font-semibold text-[#34495E]">{row.price}</td>
                <td className="px-4 py-3">
                  <Link href={row.calc} className={`${PRIMARY_BUTTON_CLASS} text-xs no-underline`}>
                    {copy.cta}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}