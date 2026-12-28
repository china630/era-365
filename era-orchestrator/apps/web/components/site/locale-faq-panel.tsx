"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Locale } from "@era/i18n-common";
import { FaqSection } from "@era/satellite-kit/ui";
import {
  getSiteHelpFaqCopy,
  type FaqGroupId,
} from "../../lib/i18n/site-help-faq-copy";
import { calcWizardHref } from "../../lib/site/calc-wizard-href";

export function LocaleFaqPanel({
  locale,
  title,
  calcLinkLabel,
  items: itemsProp,
}: {
  locale: Locale;
  title: string;
  calcLinkLabel: string;
  items?: Array<{ id: string; question: string; answer: string }>;
}) {
  const builtIn = useMemo(() => getSiteHelpFaqCopy(locale), [locale]);
  const useBuiltIn = !itemsProp?.length;
  const copy = builtIn;
  const [group, setGroup] = useState<FaqGroupId | "all">("all");

  const items = useMemo(() => {
    if (!useBuiltIn && itemsProp) return itemsProp;
    const list = copy.items;
    if (group === "all") return list;
    return list.filter((i) => i.group === group);
  }, [copy.items, group, itemsProp, useBuiltIn]);

  const faqForSection = items.map((i) => ({
    id: i.id,
    question: i.question,
    answer: i.answer,
  }));
  const sectionTitle =
    locale === "ru" ? "Вопросы" : locale === "en" ? "Questions" : "Suallar";

  return (
    <>
      <h1 className="m-0 text-2xl font-bold text-[#34495E]">{title}</h1>
      <p className="mb-4 mt-4">
        <Link
          href={calcWizardHref(locale, { mode: "pick" })}
          className="text-sm font-semibold text-[#2980B9] no-underline"
        >
          {calcLinkLabel}
        </Link>
      </p>
      {useBuiltIn ? (
        <div className="mb-6 flex flex-wrap gap-2" role="tablist">
          <FilterChip
            active={group === "all"}
            onClick={() => setGroup("all")}
            label={locale === "en" ? "All" : locale === "ru" ? "Все" : "Hamısı"}
          />
          {(Object.keys(copy.groups) as FaqGroupId[]).map((id) => (
            <FilterChip
              key={id}
              active={group === id}
              onClick={() => setGroup(id)}
              label={copy.groups[id]}
            />
          ))}
        </div>
      ) : null}
      <FaqSection title={sectionTitle} items={faqForSection} />
    </>
  );
}

function FilterChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${
        active
          ? "border-[#2980B9] bg-[#EBF5FB] text-[#2471A3]"
          : "border-[#D5DADF] bg-white text-[#5A6A75]"
      }`}
    >
      {label}
    </button>
  );
}