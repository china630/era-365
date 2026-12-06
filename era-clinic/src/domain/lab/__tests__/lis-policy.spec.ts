const prismaMock = {
  systemConfig: { findUnique: jest.fn() },
  lisDevice: { findFirst: jest.fn(), findMany: jest.fn() },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { resolveSendPolicy, buildOrgSendPolicySnapshot } from "@/domain/lab/lab-send-policy";

describe("LIS send policy", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("defaults to MANUAL when global autoSend is off", async () => {
    prismaMock.systemConfig.findUnique.mockResolvedValue(null);
    const policy = await resolveSendPolicy({ organizationId: "org-1" });
    expect(policy).toEqual({
      mode: "MANUAL",
      source: "global",
      autoSendEnabled: false,
    });
  });

  it("uses device AUTO_SEND when global enabled", async () => {
    prismaMock.systemConfig.findUnique.mockResolvedValue({ value: "true" });
    prismaMock.lisDevice.findFirst.mockResolvedValue({ sendMode: "AUTO_SEND" });
    const policy = await resolveSendPolicy({
      organizationId: "org-1",
      lisDeviceId: "dev-1",
    });
    expect(policy.mode).toBe("AUTO");
    expect(policy.source).toBe("device");
  });

  it("buildOrgSendPolicySnapshot lists devices", async () => {
    prismaMock.systemConfig.findUnique.mockResolvedValue(null);
    prismaMock.lisDevice.findMany.mockResolvedValue([
      { id: "dev-1", name: "Hema", sendMode: "TECH_REVIEW" },
    ]);
    const snap = await buildOrgSendPolicySnapshot("org-1");
    expect(snap.autoSendEnabled).toBe(false);
    expect(snap.devices).toHaveLength(1);
    expect(snap.devices[0]?.mode).toBe("MANUAL");
  });
});