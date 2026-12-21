import fs from "node:fs";
import path from "node:path";
import { emptySiteCatalog, type SiteCatalogResponse } from "../lib/site/site-catalog-types";

jest.mock("../lib/site/fetch-site-catalog", () => ({
  fetchSiteCatalog: jest.fn(),
}));

import sitemap from "../app/sitemap";
import { fetchSiteCatalog } from "../lib/site/fetch-site-catalog";

const ROOT = path.join(__dirname, "..");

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
      items: [],
    })),
  };
}

describe("sitemap and llms routes", () => {
  it("includes every catalog industry in sitemap.ts", () => {
    const src = fs.readFileSync(path.join(ROOT, "app/sitemap.ts"), "utf8");
    expect(src).toContain("/industries/${ind.slug}");
    expect(src).not.toContain('maturity === "in_development"');
    expect(src).toContain("/satellites/${s.publicSlug}");
  });

  it("lists all 20 industries and 13 solutions for az, ru and en with hreflang", async () => {
    (fetchSiteCatalog as jest.Mock).mockResolvedValue(catalogFixture());
    const entries = await sitemap();
    const urls = entries.map((row) => row.url);
    for (const locale of ["az", "ru", "en"] as const) {
      expect(urls.some((url) => url.endsWith(`/${locale}/industries`))).toBe(true);
      for (const slug of PRODUCT_SLUGS) {
        expect(urls.some((url) => url.endsWith(`/${locale}/satellites/${slug}`))).toBe(true);
      }
      for (const slug of INDUSTRY_SLUGS) {
        expect(urls.some((url) => url.endsWith(`/${locale}/industries/${slug}`))).toBe(true);
      }
    }
    const hotel = entries.find((row) => row.url.endsWith("/az/satellites/hotel"));
    expect(hotel?.alternates?.languages).toEqual(
      expect.objectContaining({
        az: expect.stringContaining("/az/satellites/hotel"),
        ru: expect.stringContaining("/ru/satellites/hotel"),
        en: expect.stringContaining("/en/satellites/hotel"),
      }),
    );
  });

  it("serves locale llms.txt and llms-full.txt", () => {
    expect(fs.existsSync(path.join(ROOT, "app/[locale]/llms.txt/route.ts"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "app/[locale]/llms-full.txt/route.ts"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "app/llms.txt/route.ts"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "app/llms-full.txt/route.ts"))).toBe(true);
  });
});
