jest.mock("@era/satellite-kit", () => ({
  fetchPoolOrganizationIdsFromOrch: jest.fn(),
  listCronOrganizationIds: jest.fn(async (_fetch: unknown, ids: string[]) => ids),
  runWithSatelliteTenant: jest.fn(async (_ctx: unknown, fn: () => Promise<unknown>) => fn()),
  CronOrganizationListError: class CronOrganizationListError extends Error {},
  SatelliteOrganizationUnboundError: class SatelliteOrganizationUnboundError extends Error {},
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    menuItemSoldOut: { findMany: jest.fn() },
    menuCategory: { findMany: jest.fn() },
  },
}));

import {
  listActiveMenuCategoriesForOutlet,
  listSoldOutMenuItemIdsForOutlet,
} from "@/lib/public-outlet.service";
import { prisma } from "@/lib/prisma";

describe("public QR menu outlet isolation", () => {
  it("loads categories only for the slug outlet", async () => {
    (prisma.menuCategory.findMany as jest.Mock).mockResolvedValue([
      {
        id: "c1",
        items: [{ id: "i1", plu: "DUP", name: "A" }],
      },
    ]);
    const rows = await listActiveMenuCategoriesForOutlet("out-disko");
    expect(prisma.menuCategory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { outletId: "out-disko" } }),
    );
    expect(rows[0].items[0].plu).toBe("DUP");
  });

  it("sold-out rows are scoped to outlet", async () => {
    await listSoldOutMenuItemIdsForOutlet("org", "out-a");
    expect(prisma.menuItemSoldOut.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: "org", outletId: "out-a", soldOut: true },
      }),
    );
  });
});