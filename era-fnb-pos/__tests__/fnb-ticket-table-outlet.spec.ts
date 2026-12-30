const posTableFindFirst = jest.fn();

jest.mock("@/lib/prisma", () => ({
  prisma: {
    posTable: { findFirst: posTableFindFirst },
  },
}));

import { findPosTableInOutlet } from "@/lib/ticket.service";

describe("findPosTableInOutlet", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("requires table in the requested outlet", async () => {
    posTableFindFirst.mockResolvedValueOnce({ id: "tbl-1", outletId: "out-b" });
    const row = await findPosTableInOutlet("tbl-1", "out-b");
    expect(row).toEqual({ id: "tbl-1", outletId: "out-b" });
    expect(posTableFindFirst).toHaveBeenCalledWith({
      where: { id: "tbl-1", outletId: "out-b" },
    });
  });

  it("returns null when table belongs to another outlet", async () => {
    posTableFindFirst.mockResolvedValueOnce(null);
    expect(await findPosTableInOutlet("tbl-1", "out-a")).toBeNull();
  });
});