const prismaMock = {
  lisConnector: { findFirst: jest.fn() },
  lisDevice: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));
jest.mock("@/domain/lis/lis-code-map-template.service", () => ({
  applyCodeMapTemplate: jest.fn().mockResolvedValue({ applied: 1 }),
}));

import { importDevicesFromListeners } from "@/domain/lis/lis-device-admin.service";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { applyCodeMapTemplate } from "@/domain/lis/lis-code-map-template.service";

describe("importDevicesFromListeners", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.lisConnector.findFirst.mockResolvedValue({ id: "conn-1", status: "ACTIVE" });
  });

  it("creates a device with TECH_REVIEW and no guessed address", async () => {
    prismaMock.lisDevice.findFirst.mockResolvedValue(null);
    prismaMock.lisDevice.create.mockResolvedValue({ id: "dev-new" });

    const res = await importDevicesFromListeners("org-1", "conn-1", "user-1", [
      { name: "mythic-18-tcp", driver: "mythic-c2" },
    ]);

    expect(res.created).toBe(1);
    const data = prismaMock.lisDevice.create.mock.calls[0][0].data;
    expect(data.sendMode).toBe("TECH_REVIEW");
    expect(data.deviceTypeId).toBe("orphee.mythic18");
    expect(JSON.parse(data.config)).toEqual({});
    expect(data.config).not.toContain("8002");
    expect(recordClinicAudit).toHaveBeenCalledWith(
      expect.anything(),
      "LisDevice",
      "dev-new",
      "listener_registered",
      expect.objectContaining({ deviceTypeId: "orphee.mythic18" }),
    );
    expect(applyCodeMapTemplate).toHaveBeenCalledWith(
      expect.objectContaining({ deviceId: "dev-new", templateKey: "orphee.mythic18" }),
    );
  });

  it("fills a missing type and does not rewrite an existing runtime config", async () => {
    prismaMock.lisDevice.findFirst.mockResolvedValue({
      id: "dev-live",
      config: JSON.stringify({ transport: "tcp-server", addr: "0.0.0.0:8002", ack: true }),
      deviceTypeId: null,
      vendor: null,
      model: null,
      protocol: null,
      templateKey: null,
      _count: { codeMaps: 4 },
    });

    const res = await importDevicesFromListeners("org-1", "conn-1", null, [
      { name: "mythic-18-tcp", driver: "mythic-c2", transport: "tcp-server", addr: "0.0.0.0:8002" },
    ]);

    expect(res.created).toBe(0);
    expect(res.updated).toBe(1);
    const data = prismaMock.lisDevice.update.mock.calls[0][0].data;
    expect(data.deviceTypeId).toBe("orphee.mythic18");
    expect(data.config).toBeUndefined();
    expect(data.sendMode).toBeUndefined();
    expect(applyCodeMapTemplate).not.toHaveBeenCalled();
  });

  it("does not apply a code-map template to an existing device with an empty map", async () => {
    prismaMock.lisDevice.findFirst.mockResolvedValue({
      id: "dev-empty",
      config: JSON.stringify({ addr: "0.0.0.0:8002" }),
      deviceTypeId: "orphee.mythic18",
      vendor: "Orphee",
      model: "Mythic 18",
      protocol: "mythic-c2",
      templateKey: "orphee.mythic18",
      _count: { codeMaps: 0 },
    });

    const res = await importDevicesFromListeners("org-1", "conn-1", "user-1", [
      { name: "mythic-18-tcp", driver: "mythic-c2" },
    ]);

    expect(res.created).toBe(0);
    expect(res.devices[0]?.codeMapApplied).toBe(false);
    expect(applyCodeMapTemplate).not.toHaveBeenCalled();
    expect(prismaMock.lisDevice.update).not.toHaveBeenCalled();
  });
});
