"use client";

import { useEffect, useMemo, useState } from "react";
import type { Locale } from "@era/i18n-common";
import { getPseoPageCopy, pseoIndexCopy } from "../../lib/i18n/pseo-page-copy";
import {
  compareSectorLabels,
  filterCompareBySector,
  type CompareSectorId,
} from "../../lib/site/compare-sector";
import type { PublicPseoPage, PublicPseoSummary } from "../../lib/site/pseo-types";
import { PseoPageView } from "./pseo-page-view";

export function CompareHubView({
  locale,
  items,
}: {
  locale: Locale;
  items: PublicPseoSummary[];
}) {
  const index = pseoIndexCopy(locale, "compare");
  const copy = getPseoPageCopy(locale);
  const sectorLabels = compareSectorLabels(locale);
  const sectors = Object.keys(sectorLabels) as CompareSectorId[];

  const [sector, setSector] = useState<CompareSectorId | "all">("all");
  const [slug, setSlug] = useState<string>("");
  const [page, setPage] = useState<PublicPseoPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [emptySector, setEmptySector] = useState(false);

  const filtered = useMemo(() => filterCompareBySector(items, sector), [items, sector]);

  useEffect(() => {
    setEmptySector(sector !== "all" && filtered.length === 0);
    if (filtered.length && !filtered.some((i) => i.slug === slug)) {
      setSlug(filtered[0]?.slug ?? "");
    }
  }, [filtered, sector, slug]);

  useEffect(() => {
    if (!slug) {
      setPage(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void fetch(`/api/public/pseo/compare/${encodeURIComponent(slug)}?locale=${locale}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (cancelled) return;
        setPage((body as PublicPseoPage)?.slug ? (body as PublicPseoPage) : null);
      })
      .catch(() => {
        if (!cancelled) setPage(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [locale, slug]);

  const bankEmpty =
    sector === "finance" &&
    filtered.length === 0 &&
    (locale === "ru"
      ? "Сравнения для банков, лизинга и BOKT готовятся. Оставьте заявку на демо — пришлём таблицу под ваш контур."
      : locale === "en"
        ? "Comparisons for banks, leasing and NBFI are being prepared. Request a demo for a tailored matrix."
        : "Bank, lizinq və BOKT müqayisələri hazırlanır. Demo sorğusu göndərin — fərdi cədvəl paylaşarıq.");

  return (
    <div>
      <h1 className="m-0 text-3xl font-bold text-[#34495E]">{index.title}</h1>
      <p className="mt-3 max-w-3xl text-base text-[#5A6A75]">{index.intro}</p>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <label className="block text-sm font-semibold text-[#34495E]">
          {locale === "ru" ? "Сектор" : locale === "en" ? "Sector" : "Sektor"}
          <select
            className="mt-1 w-full rounded-xl border border-[#D5DADF] bg-white px-3 py-2 text-sm"
            value={sector}
            onChange={(e) => setSector(e.target.value as CompareSectorId | "all")}
          >
            <option value="all">{locale === "en" ? "All" : locale === "ru" ? "Все" : "Hamısı"}</option>
            {sectors.map((id) => (
              <option key={id} value={id}>
                {sectorLabels[id]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold text-[#34495E]">
          {locale === "ru" ? "Сравнение" : locale === "en" ? "Comparison" : "Müqayisə"}
          <select
            className="mt-1 w-full rounded-xl border border-[#D5DADF] bg-white px-3 py-2 text-sm"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            disabled={filtered.length === 0}
          >
            {filtered.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.h1}
              </option>
            ))}
          </select>
        </label>
      </div>

      {emptySector ? (
        <p className="mt-6 rounded-xl border border-[#D5DADF] bg-[#F7F9FA] px-4 py-3 text-sm text-[#34495E]">
          {bankEmpty || copy.empty}
        </p>
      ) : null}

      <div className="mt-10">
        {loading ? (
          <p className="text-sm text-[#5A6A75]">{locale === "en" ? "Loading…" : locale === "ru" ? "Загрузка…" : "Yüklənir…"}</p>
        ) : page ? (
          <PseoPageView locale={locale} page={page} />
        ) : slug ? (
          <p className="text-sm text-[#5A6A75]">{copy.empty}</p>
        ) : null}
      </div>
    </div>
  );
}