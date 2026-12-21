import { NotFoundException } from "@nestjs/common";
import { SitePseoService } from "./site-pseo.service";

jest.mock("@era365/database", () => {
  const actual = jest.requireActual("@era365/database");
  return {
    ...actual,
    seedSitePseoPages: jest.fn().mockResolvedValue({
      created: 0,
      updated: 0,
      skippedLocked: 0,
      skippedUnchanged: 0,
    }),
  };
});

function row(partial: Record<string, unknown> = {}) {
  return {
    id: "11111111-1111-1111-1111-111111111111",
    cluster: "compare",
    slug: "mews",
    locale: "en",
    status: "PUBLISHED",
    metaTitle: "ERA 365 vs Mews | ERA 365",
    metaDescription: "Fact-first comparison of ERA 365 and Mews for hotel operations in Azerbaijan.",
    h1: "ERA 365 vs Mews",
    lead: "Mews is a cloud hotel PMS. ERA Hotel PMS puts folio, rates, and AZ fiscalization in one cabinet for city and resort hotels.",
    canonicalPath: "/compare/mews",
    content: { faq: [{ q: "Q", a: "A" }], adr: "hotel-folio-desk" },
    seedVersion: "wave1",
    seedLocked: false,
    sortOrder: 1,
    createdAt: new Date("2026-12-21T00:00:00.000Z"),
    updatedAt: new Date("2026-12-21T00:00:00.000Z"),
    publishedAt: new Date("2026-12-21T00:00:00.000Z"),
    ...partial,
  };
}

describe("SitePseoService public reads", () => {
  function harness(found: unknown) {
    const prisma = {
      sitePseoPage: {
        findUnique: jest.fn().mockResolvedValue(found),
        findMany: jest.fn().mockResolvedValue(found ? [found] : []),
        create: jest.fn(),
        update: jest.fn(),
      },
    };
    return { svc: new SitePseoService(prisma as never), prisma };
  }

  it("returns a published page", async () => {
    const { svc } = harness(row());
    await expect(svc.getPublicPage("compare", "en", "mews")).resolves.toMatchObject({
      slug: "mews",
      cluster: "compare",
      content: { faq: [{ q: "Q", a: "A" }] },
    });
    const published = await svc.getPublicPage("compare", "en", "mews");
    expect(published.content).not.toHaveProperty("adr");
  });

  it("hides draft and archived pages from the public read", async () => {
    const draft = harness(row({ status: "DRAFT" }));
    await expect(draft.svc.getPublicPage("compare", "en", "mews")).rejects.toBeInstanceOf(
      NotFoundException,
    );
    const archived = harness(row({ status: "ARCHIVED" }));
    await expect(
      archived.svc.getPublicPage("compare", "en", "mews"),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("lists only published rows", async () => {
    const { svc, prisma } = harness(row());
    await svc.listPublic("compare", "az");
    expect(prisma.sitePseoPage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { cluster: "compare", locale: "az", status: "PUBLISHED" },
      }),
    );
  });

  it("locks the seed after an admin patch", async () => {
    const { svc, prisma } = harness(row());
    prisma.sitePseoPage.update.mockResolvedValue(row({ seedLocked: true, h1: "Edited" }));
    await svc.patchAdmin(row().id, { h1: "Edited" });
    expect(prisma.sitePseoPage.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ seedLocked: true, h1: "Edited" }),
      }),
    );
  });
});
