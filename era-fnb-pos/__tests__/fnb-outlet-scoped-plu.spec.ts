jest.mock("@era/satellite-kit", () => ({
  searchFinanceCatalog: jest.fn(),
}));

const findFirst = jest.fn();
const findMany = jest.fn();
const transaction = jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
  fn({
    menuItem: { update: jest.fn() },
  }),
);

jest.mock("@/lib/prisma", () => ({
  prisma: {
    menuItem: { findFirst, findMany },
    ticketLine: { findFirst: jest.fn() },
    $transaction: transaction,
  },
}));

jest.mock("@/lib/menu-price-history", () => ({
  recordMenuItemPrice: jest.fn(async () => undefined),
}));

import {
  FnbPluWrongOutletError,
  resolveMenuItemIdForPlu,
} from "@/lib/menu-item-plu-resolve";
import { syncFnbChannelPrices } from "@/lib/channel-price-sync";
import { searchFinanceCatalog } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";

const ticketLineFindFirst = prisma.ticketLine.findFirst as jest.Mock;

describe("resolveMenuItemIdForPlu", () => {
  const org = "org-a";
  const outletA = "out-a";
  const outletB = "out-b";

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("picks the item in the ticket outlet", async () => {
    findFirst.mockResolvedValueOnce({ id: "item-a" });
    const id = await resolveMenuItemIdForPlu("PLU1", {
      organizationId: org,
      outletId: outletA,
    });
    expect(id).toBe("item-a");
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          plu: "PLU1",
          category: { outletId: outletA },
        }),
      }),
    );
  });

  it("rejects PLU that exists only in another outlet", async () => {
    findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "other" });
    await expect(
      resolveMenuItemIdForPlu("PLU9", { organizationId: org, outletId: outletA }),
    ).rejects.toBeInstanceOf(FnbPluWrongOutletError);
  });

  it("reuses legacy cross-outlet menuItem on the same ticket", async () => {
    findFirst.mockResolvedValueOnce(null);
    ticketLineFindFirst.mockResolvedValueOnce({ menuItemId: "legacy-item" });
    findFirst.mockResolvedValueOnce(null);
    const id = await resolveMenuItemIdForPlu("PLU-L", {
      organizationId: org,
      outletId: outletA,
      ticketId: "t1",
    });
    expect(id).toBe("legacy-item");
  });

  it("returns undefined for unknown PLU", async () => {
    findFirst.mockResolvedValue(null);
    ticketLineFindFirst.mockResolvedValue(null);
    const id = await resolveMenuItemIdForPlu("NONE", {
      organizationId: org,
      outletId: outletA,
    });
    expect(id).toBeUndefined();
  });
});

describe("syncFnbChannelPrices", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("updates every menu row sharing financeSku", async () => {
    (searchFinanceCatalog as jest.Mock).mockResolvedValue({
      source: "finance",
      items: [{ sku: "FIN-1", unitPrice: 12.5 }],
    });
    findMany.mockResolvedValue([
      { id: "m1", priceAzn: 10 },
      { id: "m2", priceAzn: 12.5 },
      { id: "m3", priceAzn: 11 },
    ]);
    const updated = await syncFnbChannelPrices("org-1");
    expect(updated).toBe(2);
    expect(transaction).toHaveBeenCalledTimes(2);
  });
});