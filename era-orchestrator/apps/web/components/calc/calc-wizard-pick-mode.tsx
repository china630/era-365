"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Locale } from "@era/i18n-common";
import type { CalcWizardCopy } from "../../lib/i18n/calc-wizard-copy";
import {
  industriesInGroup,
  sortedIndustryGroups,
} from "../../lib/site/industry-catalog-helpers";
import { siteLocalePath } from "../../lib/site/locale-path";
import type {
  PublicSiteIndustryPreset,
  SiteCatalogResponse,
} from "../../lib/site/site-catalog-types";
import { fmtAzn } from "./calc-sticky-quote";

const STEPS = [1, 2, 3, 4] as const;

export function CalcWizardPickMode({
  locale,
  copy,
  catalog,
  industrySlug,
  onIndustry,
  presets,
  activePreset,
  onPreset,
  scaleKey,
  onScale,
  optionalModules,
  modulesOn,
  onToggleModule,
  recommendedText,
  presetLabel,
  scaleLabel,
}: {
  locale: Locale;
  copy: CalcWizardCopy;
  catalog: SiteCatalogResponse;
  industrySlug: string;
  onIndustry: (slug: string) => void;
  presets: PublicSiteIndustryPreset[];
  activePreset: PublicSiteIndustryPreset | null;
  onPreset: (p: PublicSiteIndustryPreset) => void;
  scaleKey: string;
  onScale: (key: string) => void;
  optionalModules: Array<{ key: string; name: string; pricePerMonth: number }>;
  modulesOn: Set<string>;
  onToggleModule: (key: string) => void;
  recommendedText: string;
  presetLabel: (p: PublicSiteIndustryPreset) => string;
  scaleLabel: (preset: PublicSiteIndustryPreset, key: string) => string;
}) {
  const groups = useMemo(() => sortedIndustryGroups(catalog), [catalog]);
  const activeIndustry = catalog.industries.find((i) => i.slug === industrySlug);
  const defaultGroupSlug =
    activeIndustry?.groupSlug ?? groups[0]?.slug ?? "hospitality";
  const [step, setStep] = useState<(typeof STEPS)[number]>(1);
  const [groupSlug, setGroupSlug] = useState(defaultGroupSlug);

  const industriesInSelectedGroup = useMemo(
    () => industriesInGroup(catalog, groupSlug),
    [catalog, groupSlug],
  );

  const stepLabels = [copy.stepIndustry, copy.stepType, copy.stepScale, copy.stepNeeds];

  const goNext = () => setStep((s) => (s < 4 ? ((s + 1) as (typeof STEPS)[number]) : s));
  const goPrev = () => setStep((s) => (s > 1 ? ((s - 1) as (typeof STEPS)[number]) : s));

  return (
    <div className="space-y-5">
      <ol className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label={copy.kicker}>
        {stepLabels.map((label, i) => {
          const n = (i + 1) as (typeof STEPS)[number];
          const active = step === n;
          const done = step > n;
          return (
            <li key={label}>
              <button
                type="button"
                onClick={() => setStep(n)}
                className={`rounded-full border px-2.5 py-1.5 text-[0.8125rem] font-semibold ${
                  active
                    ? "border-[#2980B9] bg-[#EBF5FB] text-[#2471A3]"
                    : done
                      ? "border-[#2980B9]/40 bg-white text-[#2980B9]"
                      : "border-[#D5DADF] bg-white text-[#5A6A75]"
                }`}
              >
                {label}
              </button>
            </li>
          );
        })}
      </ol>

      {step === 1 ? (
        <>
          <h3 className="m-0 text-[1.0625rem] font-semibold text-[#34495E]">{copy.industryTitle}</h3>
          <ChipRow>
            {groups.map((g) => (
              <Chip
                key={g.slug}
                on={g.slug === groupSlug}
                onClick={() => {
                  setGroupSlug(g.slug);
                  const first = industriesInGroup(catalog, g.slug)[0];
                  if (first) onIndustry(first.slug);
                }}
              >
                {g.name}
              </Chip>
            ))}
          </ChipRow>
        </>
      ) : null}

      {step === 2 ? (
        <>
          <h3 className="m-0 text-[1.0625rem] font-semibold text-[#34495E]">{copy.typeTitle}</h3>
          <p className="m-0 text-[0.8125rem] text-[#5A6A75]">{copy.typeHint}</p>
          <ChipRow>
            {industriesInSelectedGroup.map((ind) => (
              <Chip key={ind.slug} on={ind.slug === industrySlug} onClick={() => onIndustry(ind.slug)}>
                {ind.name}
              </Chip>
            ))}
          </ChipRow>
          {presets.length > 0 ? (
            <>
              <p className="m-0 text-[0.8125rem] font-medium text-[#5A6A75]">{copy.recommendedTitle}</p>
              <ChipRow>
                {presets.map((p) => (
                  <Chip key={p.slug} on={activePreset?.slug === p.slug} onClick={() => onPreset(p)}>
                    {presetLabel(p)}
                  </Chip>
                ))}
              </ChipRow>
            </>
          ) : null}
          {industrySlug === "hotels" ? (
            <Link
              href={siteLocalePath(locale, "/industries/sanatoriums")}
              className="inline-flex rounded-[0.625rem] border border-[#D5DADF] bg-white px-3 py-2 text-sm font-medium text-[#34495E] no-underline"
            >
              {copy.sanatoriumLink}
            </Link>
          ) : null}
        </>
      ) : null}

      {step === 3 && activePreset && activePreset.scalePresets.length > 0 ? (
        <>
          <h3 className="m-0 text-[1.0625rem] font-semibold text-[#34495E]">{copy.scaleTitle}</h3>
          <p className="m-0 text-[0.8125rem] text-[#5A6A75]">{copy.scaleHint}</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {activePreset.scalePresets.map((s) => (
              <Chip key={s.key} on={scaleKey === s.key} onClick={() => onScale(s.key)}>
                {scaleLabel(activePreset, s.key)}
              </Chip>
            ))}
          </div>
        </>
      ) : step === 3 ? (
        <p className="m-0 text-sm text-[#5A6A75]">{copy.recommendedEmpty}</p>
      ) : null}

      {step === 4 ? (
        <>
          <h3 className="m-0 text-[1.0625rem] font-semibold text-[#34495E]">{copy.needsTitle}</h3>
          {optionalModules.length > 0 ? (
            <div className="rounded-2xl border border-[#D5DADF] bg-white p-4">
              {optionalModules.map((mod) => (
                <label key={mod.key} className="flex gap-2 py-2 text-sm text-[#34495E]">
                  <input
                    type="checkbox"
                    checked={modulesOn.has(mod.key)}
                    onChange={() => onToggleModule(mod.key)}
                  />
                  <span>
                    {mod.name} — {fmtAzn(mod.pricePerMonth)}
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <p className="m-0 text-sm text-[#5A6A75]">{copy.recommendedEmpty}</p>
          )}
          <p className="m-0 text-xs font-medium text-[#5A6A75]">
            {locale === "ru"
              ? "Цены без НДС (ƏDV xaric)."
              : locale === "en"
                ? "Prices exclude VAT (ƏDV)."
                : "Qiymətlər ƏDV xaric göstərilir."}
          </p>
        </>
      ) : null}

      <div className="rounded-2xl border border-[#D5DADF] bg-white p-4">
        <h3 className="m-0 text-[1.0625rem] font-semibold text-[#34495E]">{copy.recommendedTitle}</h3>
        <p className="m-0 mt-2 text-sm text-[#5A6A75]">{recommendedText}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={step === 1}
          onClick={goPrev}
          className="rounded-[0.625rem] border border-[#D5DADF] bg-white px-4 py-2 text-sm font-semibold text-[#34495E] disabled:opacity-40"
        >
          {locale === "ru" ? "Назад" : locale === "en" ? "Previous" : "Geri"}
        </button>
        <button
          type="button"
          disabled={step === 4}
          onClick={goNext}
          className="rounded-[0.625rem] border border-[#2980B9] bg-[#2980B9] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {locale === "ru" ? "Далее" : locale === "en" ? "Next" : "İrəli"}
        </button>
      </div>
    </div>
  );
}

function ChipRow({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>;
}

function Chip({
  children,
  on,
  onClick,
}: {
  children: React.ReactNode;
  on?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className={`rounded-[0.625rem] border px-3 py-2 text-sm font-medium ${
        on ? "border-[#2980B9] bg-[#EBF5FB] font-semibold text-[#2471A3]" : "border-[#D5DADF] bg-white text-[#34495E]"
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}