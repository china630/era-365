const prismaMock = {
  lisConnector: { findFirst: jest.fn() },
  lisDevice: { findMany: jest.fn() },
  labRawResult: { findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));
jest.mock("@/domain/lis/lis-device-admin.service", () => ({
  importDevicesFromListeners: jest.fn().mockResolvedValue({ created: 1, updated: 0, devices: [] }),
}));
jest.mock("@/domain/lab/lab-distributor.service", () => ({
  distributeForPatient: jest.fn(),
}));

import { backfillConnectorDevices } from "@/domain/lis/lis-device-backfill.service";
import { importDevicesFromListeners } from "@/domain/lis/lis-device-admin.service";
import { distributeForPatient } from "@/domain/lab/lab-distributor.service";

const raw = {
  id: "raw-1",
  patientRefId: "pat-1",
  deviceName: "mythic-18-tcp",
  vendor: "Orphee",
  model: "Mythic",
  protocol: "Mythic-C2",
  lisDeviceId: null,
  distState: "UNRECOGNIZED",
  distReason: "NO_DEVICE",
  labResultId: null,
  source: "INSTRUMENT",
  sampleKey: "002767",
  deviceCode: "WBC",
  valueRaw: "5.1",
  observedAt: new Date("2026-12-07T08:00:00Z"),
  connectorId: "conn-1",
};

describe("backfillConnectorDevices", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.lisConnector.findFirst.mockResolvedValue({ id: "conn-1" });
    prismaMock.lisDevice.findMany.mockResolvedValue([]);
    prismaMock.labRawResult.findMany.mockResolvedValue([
      raw,
      { ...raw, id: "raw-kept", distState: "DISTRIBUTED", labResultId: "lr-1", distReason: null },
    ]);
    prismaMock.labRawResult.findFirst.mockResolvedValue(null);
    prismaMock.labRawResult.update.mockResolvedValue({});
  });

  it("dry-run reports the Mythic row and does not write", async () => {
    const report = await backfillConnectorDevices({
      organizationId: "org-1",
      connectorId: "conn-1",
      actorUserId: "admin",
      dryRun: true,
    });
    expect(report.dryRun).toBe(true);
    expect(report.devicesCreated).toBe(1);
    expect(report.rawMatched).toBe(1);
    expect(report.rawSkipped).toBe(1);
    expect(report.rawRedistributed).toBe(1);
    expect(prismaMock.labRawResult.update).not.toHaveBeenCalled();
    expect(importDevicesFromListeners).not.toHaveBeenCalled();
    expect(distributeForPatient).not.toHaveBeenCalled();
  });

  it("apply sets lisDeviceId and re-queues only the unrecognized row", async () => {
    prismaMock.lisDevice.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { id: "dev-m", name: "mythic-18-tcp", deviceTypeId: "orphee.mythic18", vendor: "Orphee", model: "Mythic 18", protocol: "mythic-c2" },
      ]);
    const report = await backfillConnectorDevices({
      organizationId: "org-1",
      connectorId: "conn-1",
      actorUserId: "admin",
      dryRun: false,
    });
    expect(report.rawRedistributed).toBe(1);
    expect(prismaMock.labRawResult.update).toHaveBeenCalledTimes(1);
    expect(prismaMock.labRawResult.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "raw-1" },
        data: expect.objectContaining({ lisDeviceId: "dev-m", distState: "PENDING" }),
      }),
    );
    expect(distributeForPatient).toHaveBeenCalledWith("org-1", "pat-1");
  });

  it("dry-run reports a dedupeKey collision and does not assign that row", async () => {
    prismaMock.labRawResult.findFirst.mockResolvedValue({ id: "already" });
    const report = await backfillConnectorDevices({
      organizationId: "org-1",
      connectorId: "conn-1",
      actorUserId: "admin",
      dryRun: true,
    });
    expect(report.rawDedupeCollisions).toBe(1);
    expect(report.rawRedistributed).toBe(0);
    expect(prismaMock.labRawResult.update).not.toHaveBeenCalled();
  });

  it("apply skips a unique dedupeKey collision instead of aborting the batch", async () => {
    prismaMock.lisDevice.findMany.mockResolvedValue([
      { id: "dev-m", name: "mythic-18-tcp", deviceTypeId: "orphee.mythic18", vendor: "Orphee", model: "Mythic 18", protocol: "mythic-c2" },
    ]);
    prismaMock.labRawResult.findFirst.mockResolvedValue(null);
    prismaMock.labRawResult.update.mockRejectedValue({ code: "P2002" });
    const report = await backfillConnectorDevices({
      organizationId: "org-1",
      connectorId: "conn-1",
      actorUserId: "admin",
      dryRun: false,
    });
    expect(report.rawDedupeCollisions).toBe(1);
    expect(distributeForPatient).not.toHaveBeenCalled();
  });
});
