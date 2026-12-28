import Link from "next/link";
import type { Locale } from "@era/i18n-common";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import { getProductHeroAsideCopy } from "../../lib/i18n/product-hero-aside-copy";
import type { ProductPageCopy } from "../../lib/i18n/product-page-copy";
import { siteLocalePath } from "../../lib/site/locale-path";
import { siteProductIcon } from "../../lib/site/site-product-icons";
import type { PublicSiteSatellite } from "../../lib/site/site-catalog-types";

export function ProductHeroAside({
  locale,
  product,
  copy,
  fromPriceAzn,
  calcHref,
}: {
  locale: Locale;
  product: PublicSiteSatellite;
  copy: ProductPageCopy;
  fromPriceAzn: number | null;
  calcHref: string;
}) {
  const aside = getProductHeroAsideCopy(locale);
  const Icon = siteProductIcon(product.satelliteKey);
  const priceLabel =
    fromPriceAzn != null && fromPriceAzn > 0
      ? aside.fromPrice.replace(
          "{price}",
          fromPriceAzn % 1 === 0 ? String(fromPriceAzn) : fromPriceAzn.toFixed(2).replace(".", ","),
        )
      : null;

  const benefits = [aside.benefit1, aside.benefit2, aside.benefit3];

  return (
    <div className="rounded-2xl border border-[#D5DADF] bg-white p-5 shadow-sm">
      {priceLabel ? (
        <p className="m-0 text-xl font-bold text-[#34495E]">
          {priceLabel}{" "}
          <span className="text-sm font-medium text-[#5A6A75]">({aside.exclVat})</span>
        </p>
      ) : null}
      <ul className="mt-4 m-0 list-none space-y-2 p-0">
        {benefits.map((item) => (
          <li key={item} className="flex gap-2 text-sm text-[#34495E]">
            <span className="text-[#1E7A45]" aria-hidden>
              ✓
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-col gap-2">
        <Link
          href={calcHref}
          className={`${PRIMARY_BUTTON_CLASS} w-full justify-center text-center text-sm no-underline`}
        >
          {copy.ctaCalc}
        </Link>
        <Link
          href={siteLocalePath(locale, "/demo")}
          className={`${SECONDARY_BUTTON_CLASS} w-full justify-center border-[#2980B9] text-center text-sm text-[#2980B9] no-underline`}
        >
          {copy.ctaDemo}
        </Link>
      </div>
      <div className="mt-5 rounded-xl border border-dashed border-[#2980B9]/30 bg-[#F7F9FA] p-3">
        <p className="m-0 text-xs font-semibold uppercase tracking-wide text-[#2980B9]">
          {aside.previewTitle}
        </p>
        <div className="mt-2 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#EBF5FB] text-[#2980B9]">
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#E8F6EE] text-[#1E7A45]">
            ◈
          </span>
          <span className="text-xs text-[#5A6A75]">{product.name}</span>
        </div>
        <p className="mt-2 m-0 text-xs leading-relaxed text-[#5A6A75]">{aside.previewCaption}</p>
      </div>
    </div>
  );
}