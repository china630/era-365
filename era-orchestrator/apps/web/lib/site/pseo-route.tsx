import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@era/i18n-common";
import { PseoIndexView } from "../../components/site/pseo-index-view";
import { PseoPageView } from "../../components/site/pseo-page-view";
import { SiteJsonLd } from "../../components/site/site-json-ld";
import { SitePublicShell } from "../../components/site/site-public-shell";
import { getPseoPageCopy, pseoIndexCopy } from "../i18n/pseo-page-copy";
import { fetchPseoList, fetchPseoPage } from "./fetch-site-pseo";
import { siteUrl } from "./site-origins";
import {
  buildSiteMetadata,
  jsonLdBreadcrumbList,
  jsonLdFaqPage,
  jsonLdSoftwareApplication,
  pageTitle,
} from "./site-metadata";
import type { PseoCluster } from "./pseo-types";

export const PSEO_REVALIDATE = 120;

export async function pseoIndexMetadata(
  localeRaw: string,
  cluster: PseoCluster,
): Promise<Metadata> {
  if (!isLocale(localeRaw)) return {};
  const locale = localeRaw as Locale;
  const index = pseoIndexCopy(locale, cluster);
  return buildSiteMetadata({
    locale,
    path: `/${cluster}`,
    title: pageTitle(index.title),
    description: index.intro,
  });
}

export async function PseoIndexRoute({
  localeRaw,
  cluster,
}: {
  localeRaw: string;
  cluster: PseoCluster;
}) {
  if (!isLocale(localeRaw)) notFound();
  const locale = localeRaw as Locale;
  const items = await fetchPseoList(cluster, locale);
  return (
    <SitePublicShell locale={locale}>
      <PseoIndexView locale={locale} cluster={cluster} items={items} />
    </SitePublicShell>
  );
}

export async function pseoDetailMetadata(
  localeRaw: string,
  cluster: PseoCluster,
  slug: string,
): Promise<Metadata> {
  if (!isLocale(localeRaw)) return {};
  const locale = localeRaw as Locale;
  const page = await fetchPseoPage(cluster, locale, slug);
  if (!page) return {};
  return buildSiteMetadata({
    locale,
    path: page.canonicalPath || `/${cluster}/${slug}`,
    title: page.metaTitle,
    description: page.metaDescription,
    ogType: "article",
  });
}

export async function PseoDetailRoute({
  localeRaw,
  cluster,
  slug,
}: {
  localeRaw: string;
  cluster: PseoCluster;
  slug: string;
}) {
  if (!isLocale(localeRaw)) notFound();
  const locale = localeRaw as Locale;
  const page = await fetchPseoPage(cluster, locale, slug);
  if (!page) notFound();
  const copy = getPseoPageCopy(locale);
  const url = siteUrl(page.canonicalPath || `/${cluster}/${slug}`, locale);
  const jsonLd: Record<string, unknown>[] = [
    jsonLdSoftwareApplication({
      name: page.h1,
      description: page.metaDescription,
      url,
      locale,
    }),
    jsonLdBreadcrumbList([
      { name: copy.breadcrumbHome, url: siteUrl("/", locale) },
      { name: copy.clusterLabel[cluster], url: siteUrl(`/${cluster}`, locale) },
      { name: page.h1, url },
    ]),
  ];
  const faq = (page.content.faq ?? [])
    .map((item) => ({ question: item.q, answer: item.a }))
    .filter((item) => item.question && item.answer);
  const faqLd = jsonLdFaqPage(faq);
  if (faqLd) jsonLd.push(faqLd);

  return (
    <SitePublicShell locale={locale}>
      <SiteJsonLd data={jsonLd} />
      <PseoPageView locale={locale} page={page} />
    </SitePublicShell>
  );
}
