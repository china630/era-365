import { quoteLineLabel } from "../lib/site/quote-line-label";
import type { QuoteLine } from "../lib/pricing/quote-calculator";
import type { SiteCatalogResponse } from "../lib/site/site-catalog-types";
import { emptySiteCatalog } from "../lib/site/site-catalog-types";

function line(partial: Partial<QuoteLine> & Pick<QuoteLine, "id" | "kind">): QuoteLine {
  return {
    group: "subscription",
    amountAzn: 29,
    ...partial,
  };
}

describe("quoteLineLabel", () => {
  const catalog: SiteCatalogResponse = {
    ...emptySiteCatalog(),
    satellites: [
      {
        satelliteKey: "industry_hotel_pms",
        publicSlug: "hotel",
        kind: "industry",
        maturity: "prod",
        sortOrder: 1,
        imageUrl: null,
        name: "Hotel PMS",
        description: "",
        tagline: "",
        modules: [],
      },
    ],
  };

  it("never returns raw foundation or cap ids", () => {
    const foundation = quoteLineLabel(
      line({ id: "foundation", kind: "foundation" }),
      "ru",
      catalog,
    );
    const capacity = quoteLineLabel(
      line({
        id: "cap:industry_hotel_pms",
        kind: "capacity",
        key: "industry_hotel_pms",
        group: "capacity",
      }),
      "az",
      catalog,
    );
    expect(foundation).toBe("ERA Core");
    expect(capacity).toContain("Hotel PMS");
    expect(foundation).not.toMatch(/foundation|cap:/);
    expect(capacity).not.toMatch(/foundation|cap:/);
  });

  it("localizes capacity lines in en", () => {
    expect(
      quoteLineLabel(
        line({
          id: "cap:industry_hotel_pms",
          kind: "capacity",
          key: "industry_hotel_pms",
        }),
        "en",
        catalog,
      ),
    ).toBe("Hotel PMS: Extra room");
  });
});
