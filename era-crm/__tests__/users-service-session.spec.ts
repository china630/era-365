jest.mock("@era/satellite-kit", () => ({
  prismaStaffUserSubOrControlPlane: (sub: string) => ({
    OR: [{ id: sub }, { controlPlaneUserId: sub }],
  }),
}));

import { findUserProfileById } from "@/lib/users.service";

const ORCH = "00000000-0000-4000-8000-000000000099";
const CUID = "clxy1234567890abcdefghij";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findFirst: jest.fn(),
    },
  },
}));

const { prisma } = jest.requireMock("@/lib/prisma");

describe("findUserProfileById session sub", () => {
  beforeEach(() => {
    prisma.user.findFirst.mockReset();
  });

  it("resolves JWT sub via controlPlaneUserId OR", async () => {
    prisma.user.findFirst.mockResolvedValue({ id: CUID, login: "u", email: null, fullName: "U" });
    await findUserProfileById(ORCH, "org-1");
    expect(prisma.user.findFirst).toHaveBeenCalledWith({
      where: {
        organizationId: "org-1",
        OR: [{ id: ORCH }, { controlPlaneUserId: ORCH }],
      },
      select: { id: true, login: true, email: true, fullName: true },
    });
  });
});