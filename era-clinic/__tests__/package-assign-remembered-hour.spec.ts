import { rememberedSaxlaHour } from "@/domain/sanatorium/package-assign.service";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    satelliteAuditLog: {
      findMany: jest.fn(),
    },
  },
}));

import { prisma } from "@/lib/prisma";

const findMany = prisma.satelliteAuditLog.findMany as jest.Mock;

describe("rememberedSaxlaHour", () => {
  beforeEach(() => {
    findMany.mockReset();
  });

  it("returns the newest audit row that stored startHour", async () => {
    findMany.mockResolvedValue([
      { changesJson: JSON.stringify({ placed: 0 }) },
      { changesJson: JSON.stringify({ startHm: "15:30", startHour: 15 }) },
      { changesJson: JSON.stringify({ startHour: 13 }) },
    ]);
    await expect(rememberedSaxlaHour("ep-1")).resolves.toBe(15);
  });

  it("skips null startHour from later commits", async () => {
    findMany.mockResolvedValue([
      { changesJson: JSON.stringify({ startHour: null }) },
      { changesJson: JSON.stringify({ startHour: 14 }) },
    ]);
    await expect(rememberedSaxlaHour("ep-1")).resolves.toBe(14);
  });
});