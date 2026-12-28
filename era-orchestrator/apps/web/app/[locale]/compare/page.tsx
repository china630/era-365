import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@era/i18n-common";
import { CompareHubView } from "../../../components/site/compare-hub-view";
import { SitePublicShell } from "../../../components/site/site-public-shell";
import { fetchPseoList } from "../../../lib/site/fetch-site-pseo";
import { pseoIndexMetadata } from "../../../lib/site/pseo-route";

export const revalidate = 120;

export function generateStaticParams() {
  return [{ locale: "az" }, { locale: "ru" }, { locale: "en" }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return pseoIndexMetadata(locale, "compare");
}

export default async function CompareIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const items = await fetchPseoList("compare", locale);
  return (
    <SitePublicShell locale={locale}>
      <CompareHubView locale={locale} items={items} />
    </SitePublicShell>
  );
}
