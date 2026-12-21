import type { MetadataRoute } from "next";
import { fetchSiteCatalog } from "../lib/site/fetch-site-catalog";
import { buildAlternateLanguages } from "../lib/site/site-metadata";

const LOCALES = ["az", "ru", "en"] as const;
const STATIC = [
  "",
  "/satellites",
  "/industries",
  "/pricing",
  "/calculator",
  "/demo",
  "/contact",
  "/help",
  "/terms",
  "/privacy",
  "/status",
  "/partners",
] as const;

function catalogPath(path: string): string {
  return path === "" ? "/" : path;
}

function pushLocalizedEntry(
  entries: MetadataRoute.Sitemap,
  locale: (typeof LOCALES)[number],
  path: string,
  lastModified?: Date,
) {
  const marketingPath = catalogPath(path);
  entries.push({
    url: buildAlternateLanguages(marketingPath)[locale],
    lastModified: lastModified ?? new Date(),
    alternates: {
      languages: buildAlternateLanguages(marketingPath),
    },
  });
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const catalog = await fetchSiteCatalog("az");
  const entries: MetadataRoute.Sitemap = [];
  const refreshedAt = new Date();

  for (const locale of LOCALES) {
    for (const path of STATIC) {
      pushLocalizedEntry(entries, locale, path, refreshedAt);
    }
    for (const s of catalog.satellites) {
      if (!s.publicSlug) continue;
      pushLocalizedEntry(entries, locale, `/satellites/${s.publicSlug}`, refreshedAt);
    }
    for (const ind of catalog.industries) {
      pushLocalizedEntry(entries, locale, `/industries/${ind.slug}`, refreshedAt);
    }
  }

  return entries;
}