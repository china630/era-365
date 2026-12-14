import { SiteCatalogService } from "./site-catalog.service";

jest.mock("@era365/database", () => {
  const actual = jest.requireActual("@era365/database");
  return {
    ...actual,
    seedSiteCatalog: jest.fn(),
    seedSiteArchitectureEdges: jest.fn(),
    ensureAutoArchitectureEdges: jest.fn(),
    seedSiteIndustryPresets: jest.fn(),
    seedSiteContentV4: jest.fn(),
  };
});

import {
  ensureAutoArchitectureEdges,
  seedSiteArchitectureEdges,
  seedSiteCatalog,
  seedSiteContentV4,
  seedSiteIndustryPresets,
} from "@era365/database";

function model() {
  return {
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn().mockResolvedValue(null),
    count: jest.fn().mockResolvedValue(0),
  };
}

function harness() {
  const prisma = {
    satellitePublicProfile: model(),
    pricingModule: model(),
    siteIndustry: model(),
    pricingModulePublicProfile: model(),
    siteArchitectureEdge: model(),
    siteIndustryPreset: model(),
    siteIndustryGroup: model(),
    sitePageMeta: model(),
  };
  const systemConfig = {
    getJson: jest.fn().mockResolvedValue(null),
    setJson: jest.fn().mockResolvedValue(undefined),
  };
  const svc = new SiteCatalogService(prisma as never, systemConfig as never);
  return { svc, prisma, systemConfig };
}

describe("SiteCatalogService public reads", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (seedSiteContentV4 as jest.Mock).mockReset();
    (seedSiteCatalog as jest.Mock).mockReset();
    (seedSiteArchitectureEdges as jest.Mock).mockReset();
    (ensureAutoArchitectureEdges as jest.Mock).mockReset();
    (seedSiteIndustryPresets as jest.Mock).mockReset();
  });

  it("reads the catalog without seeding or content sync", async () => {
    const { svc, prisma } = harness();
    const body = await svc.getPublicCatalog("az");
    expect(body.satellites).toEqual([]);
    expect(body.industries).toEqual([]);
    expect(prisma.satellitePublicProfile.count).not.toHaveBeenCalled();
    expect(seedSiteCatalog).not.toHaveBeenCalled();
    expect(seedSiteArchitectureEdges).not.toHaveBeenCalled();
    expect(ensureAutoArchitectureEdges).not.toHaveBeenCalled();
    expect(seedSiteIndustryPresets).not.toHaveBeenCalled();
    expect(seedSiteContentV4).not.toHaveBeenCalled();
  });

  it("reads page meta without seeding", async () => {
    const { svc, prisma } = harness();
    prisma.sitePageMeta.findUnique.mockResolvedValue({
      pageKey: "home",
      locale: "az",
      title: "ERA",
      description: "Platform",
      ogImageUrl: null,
      noindex: false,
      faq: [],
      updatedAt: new Date("2026-06-01T00:00:00.000Z"),
    });
    const row = await svc.getPublicPageMeta("home", "az");
    expect(row.title).toBe("ERA");
    expect(seedSiteContentV4).not.toHaveBeenCalled();
    expect(seedSiteCatalog).not.toHaveBeenCalled();
  });

  it("still reads the catalog when startup content sync fails", async () => {
    const { svc, systemConfig } = harness();
    (seedSiteContentV4 as jest.Mock).mockRejectedValueOnce(
      new Error("seedSiteContentV4 is not a function"),
    );
    const started = svc.syncSiteContentFromRepo();
    expect(() => svc.onApplicationBootstrap()).not.toThrow();
    await expect(started).resolves.toEqual({ ok: false });
    expect(seedSiteContentV4).toHaveBeenCalledTimes(1);
    const body = await svc.getPublicCatalog("ru");
    expect(body.satellites).toEqual([]);
    expect(body.industries).toEqual([]);
    expect(systemConfig.setJson).not.toHaveBeenCalled();
    expect(seedSiteCatalog).not.toHaveBeenCalled();
  });

  it("bumps the catalog cache only after a successful content sync", async () => {
    const { svc, systemConfig } = harness();
    (seedSiteContentV4 as jest.Mock).mockResolvedValueOnce(undefined);
    systemConfig.getJson.mockResolvedValue(3);
    const result = await svc.syncSiteContentFromRepo();
    expect(result).toEqual({ ok: true });
    expect(systemConfig.setJson).toHaveBeenCalledWith(
      "site.catalog_cache_version",
      4,
    );
  });
});
