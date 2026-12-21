import { buildLlmsTxt } from "../lib/site/build-llms-txt";
import { emptySiteCatalog } from "../lib/site/site-catalog-types";
import type { PublicPseoSlug } from "../lib/site/pseo-types";

const pricing = {
  foundationMonthlyAzn: 0,
  yearlyDiscountPercent: 20,
  pricingModules: [],
} as never;

const seo = {
  llmsIntro: { az: "intro", ru: "intro", en: "ERA 365 intro" },
} as never;

describe("pSEO sitemap and llms helpers", () => {
  it("includes published pSEO rows in llms.txt", () => {
    const pseo: PublicPseoSlug[] = [
      {
        cluster: "compare",
        slug: "mews",
        locale: "en",
        h1: "ERA 365 vs Mews",
        lead: "Fact-first hotel PMS comparison for Azerbaijan operators.",
        path: "/compare/mews",
        updatedAt: "2026-12-21T00:00:00.000Z",
      },
    ];
    const body = buildLlmsTxt("en", emptySiteCatalog(), pricing, seo, "compact", pseo);
    expect(body).toContain("## Compare");
    expect(body).toContain("/en/compare/mews");
    expect(body).not.toContain("DRAFT");
  });
});
