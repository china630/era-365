import { BadRequestException } from "@nestjs/common";
import { FiscalHardwareDeviceService } from "./fiscal-hardware-device.service";

jest.mock("../security/pii-crypto.util", () => ({
  encryptText: (value: string) => `enc:${value}`,
  decryptText: (value: string) => value.replace(/^enc:/, ""),
}));

describe("FiscalHardwareDeviceService omnitech credentials", () => {
  const orgId = "00000000-0000-4000-8000-000000000099";

  function serviceWith(prisma: Record<string, unknown>) {
    return new FiscalHardwareDeviceService(prisma as never);
  }

  it("rejects omnitech create without endpoint, username and password", async () => {
    const prisma = {
      organization: { findUnique: jest.fn().mockResolvedValue({ id: orgId }) },
      fiscalHardwareDevice: { create: jest.fn(), updateMany: jest.fn() },
    };
    const svc = serviceWith(prisma);
    await expect(
      svc.create(orgId, {
        kind: "FISCAL_KKM",
        providerId: "omnitech",
        label: "Till",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.fiscalHardwareDevice.create).not.toHaveBeenCalled();
  });

  it("stores omnitech username/password and copies endpoint off the secrets blob", async () => {
    const created = {
      id: "dev-1",
      organizationId: orgId,
      kind: "FISCAL_KKM",
      providerId: "omnitech",
      label: "Till",
      outletCode: null,
      registerCode: null,
      serial: null,
      externalIdsJson: null,
      endpoint: "http://192.168.1.50:8989/v2",
      secretsCipher: "enc",
      status: "active",
      isOrgDefault: false,
      isOutletDefault: false,
      isRegisterDefault: false,
      updatedAt: new Date("2026-12-22T00:00:00.000Z"),
    };
    const prisma = {
      organization: { findUnique: jest.fn().mockResolvedValue({ id: orgId }) },
      fiscalHardwareDevice: {
        create: jest.fn().mockResolvedValue(created),
        updateMany: jest.fn(),
      },
    };
    const svc = serviceWith(prisma);
    await svc.create(orgId, {
      kind: "FISCAL_KKM",
      providerId: "omnitech",
      label: "Till",
      endpoint: "http://192.168.1.50:8989/v2",
      secrets: {
        apiUsername: "SuperApi",
        apiPassword: "secret-pass",
        taxRegime: "VAT",
        bankPosLinked: "true",
      },
    });
    const data = prisma.fiscalHardwareDevice.create.mock.calls[0]?.[0]?.data as {
      endpoint: string;
      secretsCipher: string;
    };
    expect(data.endpoint).toBe("http://192.168.1.50:8989/v2");
    expect(data.secretsCipher).toContain("apiUsername");
    expect(data.secretsCipher).toContain("apiPassword");
    expect(data.secretsCipher).not.toContain("taxRegime");
    expect(data.secretsCipher).not.toContain("bankPosLinked");
    expect(data.secretsCipher).not.toContain("apiToken");
  });
});
