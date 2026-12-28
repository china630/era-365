import { randomInt } from "crypto";
import { generateStaffPin } from "@era/satellite-kit";
import { verifyStaffPasswordHash } from "../../auth/staff-password.util";
import {
  defaultSatelliteStaffLogin,
  normalizeSatelliteStaffLogin,
  resolveSatelliteStaffLogin,
  normalizeNewSatelliteStaffPin,
  requireSatelliteStaffPinHash,
  verifyStoredStaffPin,
  assertSatelliteLoginAvailable,
} from "./workforce-staff-login";
import { hashStaffPin } from "@era/satellite-kit/auth/staff-pin";

describe("workforce-staff-login", () => {
  const empId = "08e0a901-1234-4678-9abc-def012345678";
  /** Per-run PIN — not a product default. */
  const LEGACY_PLAIN_PIN = generateStaffPin(6);

  it("defaultSatelliteStaffLogin uses employment id hex prefix", () => {
    expect(defaultSatelliteStaffLogin(empId)).toBe("emp-08e0a901");
  });

  it("normalizeSatelliteStaffLogin lowercases valid login", () => {
    expect(normalizeSatelliteStaffLogin("Rena.Kangarli")).toBe("rena.kangarli");
  });

  it("resolve prefers override then stored then default", () => {
    expect(resolveSatelliteStaffLogin(empId, "stored.login", "override")).toBe(
      "override",
    );
    expect(resolveSatelliteStaffLogin(empId, "stored.login", undefined)).toBe(
      "stored.login",
    );
    expect(resolveSatelliteStaffLogin(empId, null, undefined)).toBe(
      "emp-08e0a901",
    );
  });

  it("normalizeNewSatelliteStaffPin rejects weak PIN and invents nothing", () => {
    expect(normalizeNewSatelliteStaffPin(undefined)).toBeUndefined();
    // secrets-scan:allow weak-PIN policy vector (blocklist probe, not a credential)
    expect(() => normalizeNewSatelliteStaffPin("0000")).toThrow(
      expect.objectContaining({
        response: expect.objectContaining({ code: "PIN_WEAK" }),
      }),
    );
  });

  it("requireSatelliteStaffPinHash throws PIN_REQUIRED when empty", async () => {
    await expect(requireSatelliteStaffPinHash({})).rejects.toMatchObject({
      response: expect.objectContaining({ code: "PIN_REQUIRED" }),
    });
  });

  it("requireSatelliteStaffPinHash reuses stored hash", async () => {
    const salt = "a".repeat(32);
    const hash = "b".repeat(128);
    // secrets-scan:allow synthetic scrypt-shaped hash vector (not a real secret)
    const pinHash = `${salt}:${hash}`;
    await expect(
      requireSatelliteStaffPinHash({ satelliteStaffPinHash: pinHash }),
    ).resolves.toBe(pinHash);
  });

  it("login verify accepts runtime 4-digit PIN scrypt hash", async () => {
    const pin = String(randomInt(1000, 10000));
    const hash = await hashStaffPin(pin);
    await expect(verifyStaffPasswordHash(pin, hash)).resolves.toBe(true);
  });

  it("verifyStoredStaffPin accepts legacy plaintext with TODO(contract) path", async () => {
    await expect(
      verifyStoredStaffPin(LEGACY_PLAIN_PIN, { satelliteStaffPin: LEGACY_PLAIN_PIN }),
    ).resolves.toBe(true);
    await expect(
      verifyStoredStaffPin("wrong", { satelliteStaffPin: LEGACY_PLAIN_PIN }),
    ).resolves.toBe(false);
  });

  describe("assertSatelliteLoginAvailable", () => {
    const ORG = "44444444-4444-4444-8444-444444444444";

    it("passes when login is free", async () => {
      const prisma = {
        workforceEmployment: { findFirst: jest.fn().mockResolvedValue(null) },
      };
      await expect(
        assertSatelliteLoginAvailable(prisma, ORG, "free.login"),
      ).resolves.toBeUndefined();
      expect(prisma.workforceEmployment.findFirst).toHaveBeenCalledWith({
        where: {
          organizationId: ORG,
          status: "ACTIVE",
          satelliteStaffLogin: { equals: "free.login", mode: "insensitive" },
        },
      });
    });

    it("throws LOGIN_TAKEN when another active employment holds the login", async () => {
      const prisma = {
        workforceEmployment: {
          findFirst: jest.fn().mockResolvedValue({ id: "other-emp" }),
        },
      };
      await expect(
        assertSatelliteLoginAvailable(prisma, ORG, "Taken.Login", "self-emp"),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: "LOGIN_TAKEN" }),
      });
      expect(prisma.workforceEmployment.findFirst).toHaveBeenCalledWith({
        where: {
          organizationId: ORG,
          status: "ACTIVE",
          satelliteStaffLogin: { equals: "taken.login", mode: "insensitive" },
          id: { not: "self-emp" },
        },
      });
    });
  });
});
