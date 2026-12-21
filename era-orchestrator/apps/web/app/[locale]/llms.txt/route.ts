import { isLocale, type Locale } from "@era/i18n-common";
import { buildLlmsTxt } from "../../../lib/site/build-llms-txt";
import { fetchPublicPricingSnapshot } from "../../../lib/pricing/fetch-public-pricing";
import { fetchSiteCatalog } from "../../../lib/site/fetch-site-catalog";
import { fetchSiteSeoConfig } from "../../../lib/site/fetch-site-seo-config";
import { fetchPseoSlugs } from "../../../lib/site/fetch-site-pseo";

export const revalidate = 3600;

export async function GET(
  _request: Request,
  context: { params: Promise<{ locale: string }> },
): Promise<Response> {
  const { locale: raw } = await context.params;
  const locale: Locale = isLocale(raw) ? raw : "az";
  const [catalog, pricing, seo, pseo] = await Promise.all([
    fetchSiteCatalog(locale),
    fetchPublicPricingSnapshot(),
    fetchSiteSeoConfig(),
    fetchPseoSlugs(),
  ]);
  const body = buildLlmsTxt(locale, catalog, pricing, seo, "compact", pseo);
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
