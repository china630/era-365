import { hashStaffPin } from "@era/satellite-kit";
import {
  recordStaffSatelliteImportLabel,
  verifyStaffPasswordForUser,
} from "./staff-password-registry";

describe("staff-password-registry", () => {
  const prisma = {
    userStaffSatelliteImport: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
  };

  beforeEach(() => jest.clearAllMocks());

  it("verifies against primary hash only", async () => {
    const pin = "4821"; // secrets-scan:allow synthetic PIN vector (hash verify path, not a credential)
    const primary = await hashStaffPin(pin);
    await expect(
      verifyStaffPasswordForUser(
        prisma as never,
        { id: "u1", passwordHash: primary },
        pin,
      ),
    ).resolves.toBe(true);
    await expect(
      verifyStaffPasswordForUser(
        prisma as never,
        { id: "u1", passwordHash: primary },
        "0000",
      ),
    ).resolves.toBe(false);
  });

  it("recordStaffSatelliteImportLabel is idempotent", async () => {
    prisma.userStaffSatelliteImport.findUnique.mockResolvedValue({ id: "x" });
    await recordStaffSatelliteImportLabel(prisma as never, {
      userId: "u1",
      label: "satellite:hotel:abc",
    });
    expect(prisma.userStaffSatelliteImport.create).not.toHaveBeenCalled();
  });
});