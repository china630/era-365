import { SITE_INDUSTRY_CATALOG_SEEDS } from "@era365/database";

const PUBLISHED = [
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

describe("SITE_INDUSTRY_CATALOG_SEEDS", () => {
  it("gives every published industry a non-empty product list", () => {
    const bySlug = new Map(SITE_INDUSTRY_CATALOG_SEEDS.map((row) => [row.slug, row]));
    for (const slug of PUBLISHED) {
      const row = bySlug.get(slug);
      expect(row).toBeDefined();
      expect(row?.items.length).toBeGreaterThan(0);
    }
  });

  it("links leasing and nbco-mfi to Bank CBS and the former leasing-nbco modules", () => {
    for (const slug of ["leasing", "nbco-mfi"] as const) {
      const row = SITE_INDUSTRY_CATALOG_SEEDS.find((item) => item.slug === slug);
      const keys = (row?.items ?? []).map(
        (item) => `${item.satelliteKey}:${item.moduleKey ?? ""}`,
      );
      expect(keys).toEqual(
        expect.arrayContaining([
          "industry_banking:",
          "industry_banking:banking_loans",
          "industry_banking:banking_collections",
          "industry_banking:banking_dbo",
        ]),
      );
    }
  });
});
