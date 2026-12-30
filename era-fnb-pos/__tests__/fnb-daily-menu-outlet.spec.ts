import { replaceDailyMenuBoard } from "@/lib/menu.service";

const menuItemCount = jest.fn();
const deleteMany = jest.fn();
const createMany = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        menuItem: { count: menuItemCount },
        dailyMenuEntry: { deleteMany, createMany },
      }),
  },
}));

describe("replaceDailyMenuBoard outlet guard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    menuItemCount.mockResolvedValue(1);
    deleteMany.mockResolvedValue({ count: 0 });
    createMany.mockResolvedValue({ count: 1 });
  });

  it("rejects item ids from another outlet", async () => {
    menuItemCount.mockResolvedValue(0);
    await expect(
      replaceDailyMenuBoard({
        outletId: "out-a",
        boardDate: new Date("2026-01-01T00:00:00.000Z"),
        organizationId: "org",
        menuItemIds: ["item-other-outlet"],
      }),
    ).rejects.toMatchObject({ code: "DAILY_MENU_ITEM_OUTLET" });
    expect(createMany).not.toHaveBeenCalled();
  });

  it("saves when all items belong to the outlet", async () => {
    await replaceDailyMenuBoard({
      outletId: "out-a",
      boardDate: new Date("2026-01-01T00:00:00.000Z"),
      organizationId: "org",
      menuItemIds: ["item-a"],
    });
    expect(deleteMany).toHaveBeenCalled();
    expect(createMany).toHaveBeenCalled();
  });
});