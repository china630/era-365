jest.mock("@/lib/fnb-org-profile", () => ({
  getFnbOrgProfile: jest.fn(async () => ({ businessDayStart: "06:00" })),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    fnbManagerRequest: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

import {
  ManagerRequestGuardError,
  assertNoBlockingManagerRequests,
} from "@/lib/services/manager-request-guards.service";

const { prisma } = jest.requireMock("@/lib/prisma") as {
  prisma: { fnbManagerRequest: { findMany: jest.Mock; updateMany: jest.Mock } };
};

describe("assertNoBlockingManagerRequests", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.fnbManagerRequest.updateMany.mockResolvedValue({ count: 0 });
  });

  it("blocks pay-style check when any line request is pending", async () => {
    prisma.fnbManagerRequest.findMany.mockResolvedValue([
      {
        id: "req1",
        operationType: "VOID_LINE",
        paramsJson: { lineId: "line-a" },
      },
    ]);
    await expect(
      assertNoBlockingManagerRequests({
        organizationId: "org",
        ticketId: "t1",
      }),
    ).rejects.toMatchObject({
      httpStatus: 409,
      code: "MANAGER_REQUEST_PENDING",
    } satisfies Partial<ManagerRequestGuardError>);
  });

  it("ignores the executing request when exceptRequestId is set", async () => {
    prisma.fnbManagerRequest.findMany.mockResolvedValue([]);
    await assertNoBlockingManagerRequests({
      organizationId: "org",
      ticketId: "t1",
      lineIds: ["line-a"],
      exceptRequestId: "req-exec",
    });
    expect(prisma.fnbManagerRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ NOT: { id: "req-exec" } }),
      }),
    );
  });
});