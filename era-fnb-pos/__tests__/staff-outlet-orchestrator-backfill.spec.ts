const mockDiscover = jest.fn();

jest.mock("@era/satellite-kit", () => ({
  runWithSatelliteTenant: async (_ctx: unknown, fn: () => Promise<unknown>) => fn(),
}));

jest.mock("@/lib/prisma", () => ({ prisma: { fnbSetting: { findFirst: jest.fn() } } }));

jest.mock("@prisma/client", () => {
  const actual = jest.requireActual("@prisma/client");
  return {
    ...actual,
    PrismaClient: jest.fn().mockImplementation(() => ({
      staffRoster: {
        findMany: (...args: unknown[]) => mockDiscover(...args),
      },
      $disconnect: jest.fn(),
    })),
  };
});

import { discoverStaffOutletBackfillOrganizationIds } from "@/lib/staff-outlet-orchestrator-backfill.service";

describe("staff-outlet orchestrator backfill worker", () => {
  beforeEach(() => {
    mockDiscover.mockReset();
  });

  it("discovers organization ids with an unscoped prisma client", async () => {
    mockDiscover.mockResolvedValue([
      { organizationId: "org-a" },
      { organizationId: "org-b" },
    ]);
    const ids = await discoverStaffOutletBackfillOrganizationIds();
    expect(ids).toEqual(["org-a", "org-b"]);
    expect(mockDiscover).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ cpEmploymentId: { not: null } }),
        distinct: ["organizationId"],
      }),
    );
  });
});