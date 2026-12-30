/** Ensures nurse `mine=1` can resolve Practitioner when User.id equals JWT sub (orchestrator UUID). */

jest.mock("@/lib/prisma", () => ({
  prisma: {
    practitioner: {
      findFirst: jest.fn(),
    },
  },
}));

import { findPractitionerIdByUserId } from "@/domain/procedure/procedure-order.service";

const ORCH_SUB = "00000000-0000-4000-8000-000000000011";

describe("findPractitionerIdByUserId", () => {
  it("looks up practitioner by session sub as User.id", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.practitioner.findFirst.mockResolvedValue({ id: "pr-1" });

    const row = await findPractitionerIdByUserId(ORCH_SUB);
    expect(row).toEqual({ id: "pr-1" });
    expect(prisma.practitioner.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: ORCH_SUB }),
      }),
    );
  });
});