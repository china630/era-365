import Link from "next/link";
import type { Locale } from "@era/i18n-common";
import { getPseoPageCopy, pseoIndexCopy } from "../../lib/i18n/pseo-page-copy";
import { siteLocalePath } from "../../lib/site/locale-path";
import type { PseoCluster, PublicPseoSummary } from "../../lib/site/pseo-types";

export function PseoIndexView({
  locale,
  cluster,
  items,
}: {
  locale: Locale;
  cluster: PseoCluster;
  items: PublicPseoSummary[];
}) {
  const copy = getPseoPageCopy(locale);
  const index = pseoIndexCopy(locale, cluster);
  return (
    <div>
      <h1 className="m-0 text-3xl font-bold text-[#34495E]">{index.title}</h1>
      <p className="mt-3 max-w-3xl text-base text-[#5A6A75]">{index.intro}</p>
      {items.length === 0 ? (
        <p className="mt-8 text-sm text-[#5A6A75]">{copy.empty}</p>
      ) : (
        <ul className="mt-8 grid list-none gap-4 p-0 md:grid-cols-2">
          {items.map((item) => (
            <li key={item.slug} className="rounded-2xl border border-[#D5DADF] bg-white p-5">
              <Link
                href={siteLocalePath(locale, item.canonicalPath)}
                className="text-lg font-semibold text-[#34495E] no-underline hover:text-[#2980B9]"
              >
                {item.h1}
              </Link>
              <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[#5A6A75]">{item.lead}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
