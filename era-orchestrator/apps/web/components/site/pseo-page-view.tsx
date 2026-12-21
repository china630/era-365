import Link from "next/link";
import type { Locale } from "@era/i18n-common";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { getPseoPageCopy } from "../../lib/i18n/pseo-page-copy";
import { siteLocalePath } from "../../lib/site/locale-path";
import type { PublicPseoPage } from "../../lib/site/pseo-types";

export function PseoPageView({
  locale,
  page,
}: {
  locale: Locale;
  page: PublicPseoPage;
}) {
  const copy = getPseoPageCopy(locale);
  const content = page.content ?? {};
  const faq = content.faq ?? [];
  const demoHref = siteLocalePath(locale, content.cta?.demoPath || "/demo");
  const calcHref = siteLocalePath(locale, content.cta?.calculatorPath || "/calculator");

  return (
    <article>
      <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#2980B9]">
        {content.kicker || copy.clusterLabel[page.cluster]}
      </p>
      <h1 className="mt-2 text-3xl font-bold text-[#34495E]">{page.h1}</h1>
      <p className="mt-4 max-w-3xl text-base leading-relaxed text-[#5A6A75]">{page.lead}</p>

      {content.competitorPricing ? (
        <p className="mt-4 rounded-xl border border-[#D5DADF] bg-[#F7F9FA] px-4 py-3 text-sm text-[#34495E]">
          <span className="font-semibold">{copy.competitorPricing}: </span>
          {content.competitorPricing}
        </p>
      ) : null}

      {(content.sections ?? []).map((section) => (
        <section key={section.heading} className="mt-10 max-w-3xl">
          <h2 className="m-0 text-xl font-semibold text-[#34495E]">{section.heading}</h2>
          <p className="mt-3 text-sm leading-relaxed text-[#5A6A75]">{section.body}</p>
        </section>
      ))}

      {content.matrix?.length ? (
        <section className="mt-10 overflow-x-auto">
          <h2 className="m-0 text-xl font-semibold text-[#34495E]">
            {content.matrixTitle || copy.clusterLabel.compare}
          </h2>
          <table className="mt-4 w-full min-w-[36rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#D5DADF] text-[#34495E]">
                <th className="py-2 pr-3 font-semibold">{copy.matrixCapability}</th>
                <th className="py-2 pr-3 font-semibold">{copy.matrixCompetitor}</th>
                <th className="py-2 font-semibold">{copy.matrixEra}</th>
              </tr>
            </thead>
            <tbody>
              {content.matrix.map((row) => (
                <tr key={row.capability} className="border-b border-[#EBEDF0] align-top">
                  <td className="py-2 pr-3 font-medium text-[#34495E]">{row.capability}</td>
                  <td className="py-2 pr-3 text-[#5A6A75]">{row.competitor}</td>
                  <td className="py-2 text-[#5A6A75]">{row.era}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {content.modules?.length ? (
        <section className="mt-10">
          <h2 className="m-0 text-xl font-semibold text-[#34495E]">{copy.modules}</h2>
          <ul className="mt-3 flex list-none flex-wrap gap-2 p-0">
            {content.modules.map((mod) => (
              <li key={mod}>
                <Link
                  href={siteLocalePath(
                    locale,
                    `/satellites/${mod === "auto-service" ? "auto" : mod}`,
                  )}
                  className="inline-flex rounded-full border border-[#2980B9]/25 bg-[#EBF5FB] px-3 py-1 text-sm text-[#2471A3] no-underline"
                >
                  {copy.moduleLabel[mod] || mod}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {content.industries?.length ? (
        <section className="mt-8">
          <h2 className="m-0 text-xl font-semibold text-[#34495E]">{copy.industries}</h2>
          <ul className="mt-3 flex list-none flex-wrap gap-2 p-0">
            {content.industries.map((ind) => (
              <li key={ind}>
                <Link
                  href={siteLocalePath(locale, `/industries/${ind}`)}
                  className="inline-flex rounded-full border border-[#D5DADF] bg-white px-3 py-1 text-sm text-[#34495E] no-underline"
                >
                  {copy.industryLabel[ind] || ind}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {faq.length ? (
        <section className="mt-12 max-w-3xl">
          <h2 className="m-0 text-xl font-semibold text-[#34495E]">{copy.faq}</h2>
          <ul className="mt-4 m-0 list-none space-y-2 p-0">
            {faq.map((item) => (
              <li key={item.q} className="rounded-xl border border-[#D5DADF] bg-white">
                <details className="group">
                  <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-[#34495E] [&::-webkit-details-marker]:hidden">
                    <span>{item.q}</span>
                    <span className="shrink-0 text-[#5A6A75] group-open:rotate-180" aria-hidden>
                      ▾
                    </span>
                  </summary>
                  <div className="border-t border-[#D5DADF]/80 px-4 py-3">
                    <p className="m-0 text-sm leading-relaxed text-[#5A6A75]">{item.a}</p>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {content.related?.length ? (
        <section className="mt-10">
          <h2 className="m-0 text-xl font-semibold text-[#34495E]">{copy.related}</h2>
          <ul className="mt-3 m-0 list-none space-y-1 p-0 text-sm">
            {content.related.map((rel) => (
              <li key={`${rel.cluster}-${rel.slug}`}>
                <Link
                  href={siteLocalePath(locale, rel.path)}
                  className="text-[#2980B9] no-underline hover:underline"
                >
                  {rel.title || `${copy.clusterLabel[rel.cluster]} / ${rel.slug}`}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-12 rounded-2xl border border-[#D5DADF] bg-[#F7F9FA] px-6 py-8 text-center">
        <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href={demoHref} className={`${PRIMARY_BUTTON_CLASS} text-sm no-underline`}>
            {content.cta?.demoLabel || copy.faq}
          </Link>
          <Link href={calcHref} className={`${SECONDARY_BUTTON_CLASS} text-sm no-underline`}>
            {content.cta?.calcLabel || copy.modules}
          </Link>
        </div>
      </section>
    </article>
  );
}
