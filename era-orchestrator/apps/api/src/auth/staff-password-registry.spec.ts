import { hashStaffPin } from "@era/satellite-kit";
import {
  addStaffPasswordCredential,
  verifyStaffPasswordForUser,
} from "./staff-password-registry";

describe("staff-password-registry", () => {
  const prisma = {
    userStaffPasswordCredential: {
      findMany: jest.fn(),
      create: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
  };

  beforeEach(() => jest.clearAllMocks());

  it("verifies against primary and alternate hashes", async () => {
    const pin = "4821"; // secrets-scan:allow synthetic PIN vector (hash verify path, not a credential)
    const alt = await hashStaffPin(pin);
    prisma.user.findUnique.mockResolvedValue({ passwordHash: "sso:no-password" });
    prisma.userStaffPasswordCredential.findMany.mockResolvedValue([
      { passwordHash: alt },
    ]);
    await expect(
      verifyStaffPasswordForUser(
        prisma as never,
        { id: "u1", passwordHash: "sso:no-password" },
        pin,
      ),
    ).resolves.toBe(true);
  });

  it("addStaffPasswordCredential skips duplicate hash", async () => {
    prisma.user.findUnique.mockResolvedValue({ passwordHash: "h1" });
    prisma.userStaffPasswordCredential.findMany.mockResolvedValue([
      { passwordHash: "h2" },
    ]);
    await addStaffPasswordCredential(prisma as never, {
      userId: "u1",
      passwordHash: "h2",
      label: "satellite:test",
    });
    expect(prisma.userStaffPasswordCredential.create).not.toHaveBeenCalled();
  });
});