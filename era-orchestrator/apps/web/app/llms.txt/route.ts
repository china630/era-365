import { buildLlmsTxt } from "../../lib/site/build-llms-txt";
import { fetchPublicPricingSnapshot } from "../../lib/pricing/fetch-public-pricing";
import { fetchSiteCatalog } from "../../lib/site/fetch-site-catalog";
import { fetchSiteSeoConfig } from "../../lib/site/fetch-site-seo-config";
import { fetchPseoSlugs } from "../../lib/site/fetch-site-pseo";

export const revalidate = 3600;

export async function GET(): Promise<Response> {
  const [catalog, pricing, seo, pseo] = await Promise.all([
    fetchSiteCatalog("en"),
    fetchPublicPricingSnapshot(),
    fetchSiteSeoConfig(),
    fetchPseoSlugs(),
  ]);
  const body = buildLlmsTxt("en", catalog, pricing, seo, "compact", pseo);
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}