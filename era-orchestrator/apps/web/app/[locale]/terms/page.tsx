import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { isLocale, type Locale } from "@era/i18n-common";
import { LegalMarkdown } from "../../../components/site/legal-markdown";
import { SitePublicShell } from "../../../components/site/site-public-shell";
import { loadTermsMarkdown } from "../../../lib/legal/load-terms-markdown";
import { fetchSiteCatalog } from "../../../lib/site/fetch-site-catalog";
import { buildStaticPageMetadata } from "../../../lib/site/build-static-page-metadata";

export const revalidate = 120;

export function generateStaticParams() {
  return [{ locale: "az" }, { locale: "ru" }, { locale: "en" }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: raw } = await params;
  if (!isLocale(raw)) return {};
  const locale = raw as Locale;
  const t = await getTranslations({ locale, namespace: "terms" });
  return buildStaticPageMetadata(locale, "terms", "/terms", {
    title: t("title"),
    description: t("intro"),
  });
}

export default async function LocaleTermsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const catalog = await fetchSiteCatalog(locale);
  const markdown = loadTermsMarkdown(locale);

  return (
    <SitePublicShell locale={locale} catalog={catalog}>
      <LegalMarkdown markdown={markdown} />
    </SitePublicShell>
  );
}