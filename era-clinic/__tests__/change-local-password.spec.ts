import { randomBytes } from "crypto";
import { changeLocalPassword, LocalPasswordError } from "@/lib/change-local-password";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

/** Per-run test secrets — not product defaults. */
const CURRENT_PIN = randomBytes(3).toString("hex").replace(/\D/g, "").padEnd(6, "7").slice(0, 6);
const NEW_PASSWORD = `np-${randomBytes(6).toString("base64url")}`;

describe("clinic changeLocalPassword", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("rejects SSO accounts", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.user.findUnique.mockResolvedValue({
      id: "u1",
      status: "ACTIVE",
      passwordHash: "sso:no-password",
    });
    await expect(
      changeLocalPassword({
        userId: "u1",
        currentPassword: "anything",
        newPassword: NEW_PASSWORD,
      }),
    ).rejects.toMatchObject({ name: "UnifiedLocalPasswordError", status: 403 });
  });

  it("rejects wrong current password", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.user.findUnique.mockResolvedValue({
      id: "u1",
      status: "ACTIVE",
      passwordHash: `salt:${CURRENT_PIN}`,
    });
    await expect(
      changeLocalPassword({
        userId: "u1",
        currentPassword: "wrong",
        newPassword: NEW_PASSWORD,
      }),
    ).rejects.toBeInstanceOf(LocalPasswordError);
  });

  it("updates hash when current PIN matches", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.user.findUnique.mockResolvedValue({
      id: "u1",
      status: "ACTIVE",
      passwordHash: `salt:${CURRENT_PIN}`,
    });
    prisma.user.update.mockResolvedValue({ id: "u1" });
    await changeLocalPassword({
      userId: "u1",
      currentPassword: CURRENT_PIN,
      newPassword: NEW_PASSWORD,
    });
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "u1" },
        data: { passwordHash: `salt:${NEW_PASSWORD}` },
      }),
    );
  });
});
