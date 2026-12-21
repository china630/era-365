import fs from "node:fs";
import path from "node:path";
import { buildLlmsTxt } from "../lib/site/build-llms-txt";
import { emptySiteCatalog, type SiteCatalogResponse } from "../lib/site/site-catalog-types";
import type { PublicPricingResponse } from "../lib/public-pricing-types";
import type { SiteSeoRuntimeConfig } from "../lib/site/fetch-site-seo-config";

const ROOT = path.join(__dirname, "..");
const CONTENT = path.join(
  ROOT,
  "../../packages/database/prisma/data/site-content-v4.json",
);
const SEED = path.join(
  ROOT,
  "../../packages/database/prisma/lib/core/site-catalog-seed.ts",
);

const PRODUCT_SLUGS = [
  "finance",
  "hotel",
  "clinic",
  "fnb",
  "retail",
  "auto",
  "logistics",
  "wholesale",
  "crm",
  "workforce",
  "construction",
  "banking",
  "data-hub",
];

const INDUSTRY_SLUGS = [
  "hotels",
  "restaurants",
  "sanatoriums",
  "clinics",
  "laboratories",
  "hospitals",
  "retail",
  "wholesale",
  "logistics",
  "auto-service",
  "construction",
  "real-estate",
  "banks",
  "leasing",
  "nbco-mfi",
  "manufacturing",
  "business-services",
  "public-sector",
  "beauty-fitness",
  "education",
];

function catalogFixture(): SiteCatalogResponse {
  return {
    ...emptySiteCatalog(),
    satellites: PRODUCT_SLUGS.map((slug, i) => ({
      satelliteKey: slug,
      publicSlug: slug,
      kind: "industry",
      maturity: "pilot" as const,
      sortOrder: i,
      imageUrl: null,
      name: slug,
      description: `${slug} description`,
      tagline: "",
      modules: [],
    })),
    industries: INDUSTRY_SLUGS.map((slug, i) => ({
      slug,
      maturity: slug === "education" ? ("in_development" as const) : ("pilot" as const),
      sortOrder: i,
      imageUrl: null,
      name: slug,
      description: `${slug} industry`,
      calcPrefill: null,
      items: [
        {
          satelliteKey: "finance",
          moduleKey: null,
          role: "C",
          sortOrder: 1,
          publicSlug: "finance",
          name: "ERA Core",
          maturity: "prod" as const,
        },
      ],
    })),
  };
}

const pricing = {
  unavailable: false,
  foundationMonthlyAzn: 29,
  yearlyDiscountPercent: 20,
  pricingModules: [],
} as unknown as PublicPricingResponse;

const seo = {
  llmsIntro: { az: "ERA 365", ru: "ERA 365", en: "ERA 365" },
} as unknown as SiteSeoRuntimeConfig;

describe("public site catalog coverage", () => {
  it("keeps 13 products and 20 industries in the v4 JSON with az/ru/en copy", () => {
    const data = JSON.parse(fs.readFileSync(CONTENT, "utf8")) as {
      products: Record<string, { descriptions?: Record<string, string> }>;
      industries: Record<string, { descriptions?: Record<string, string> }>;
    };
    expect(Object.keys(data.products).sort()).toEqual([...PRODUCT_SLUGS].sort());
    expect(Object.keys(data.industries).sort()).toEqual([...INDUSTRY_SLUGS].sort());
    for (const slug of PRODUCT_SLUGS) {
      for (const locale of ["az", "ru", "en"] as const) {
        expect(data.products[slug]?.descriptions?.[locale]?.trim().length).toBeGreaterThan(20);
      }
    }
    for (const slug of INDUSTRY_SLUGS) {
      for (const locale of ["az", "ru", "en"] as const) {
        expect(data.industries[slug]?.descriptions?.[locale]?.trim().length).toBeGreaterThan(20);
      }
    }
  });

  it("seeds non-empty items for every published industry slug", () => {
    const seed = fs.readFileSync(SEED, "utf8");
    for (const slug of INDUSTRY_SLUGS) {
      expect(seed).toContain(`slug: "${slug}"`);
    }
    for (const slug of ["laboratories", "leasing", "nbco-mfi", "manufacturing", "business-services"]) {
      const block = seed.split(`slug: "${slug}"`)[1] ?? "";
      expect(block).toMatch(/items:\s*\[[\s\S]*satelliteKey:/);
    }
  });

  it("lists all 20 industries and 13 solutions in llms.txt for az, ru and en", () => {
    const catalog = catalogFixture();
    for (const locale of ["az", "ru", "en"] as const) {
      const body = buildLlmsTxt(locale, catalog, pricing, seo, "compact");
      for (const slug of PRODUCT_SLUGS) {
        expect(body).toContain(`/satellites/${slug}`);
      }
      for (const slug of INDUSTRY_SLUGS) {
        expect(body).toContain(`/industries/${slug}`);
      }
    }
  });

  it("does not render raw foundation or cap ids from industry-page-view", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "components/industries/industry-page-view.tsx"),
      "utf8",
    );
    expect(src).toContain("quoteLineLabel");
    expect(src).not.toContain('line.id.replace(/^module:/, "")');
  });

  it("localizes the industries index filter and drops the English Filter heading", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "components/industries/industries-index-view.tsx"),
      "utf8",
    );
    expect(src).not.toContain(">Filter<");
    expect(src).toContain("copy.indexFilterLabel");
  });
});
