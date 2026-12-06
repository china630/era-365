const prismaMock = {
  patientRef: { findFirst: jest.fn() },
  labRawResult: { findFirst: jest.fn(), update: jest.fn() },
  labResult: { findFirst: jest.fn(), update: jest.fn() },
  $transaction: jest.fn(),
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));
jest.mock("@/domain/lab/lab-raw-results.service", () => ({
  appendRawResultVersion: jest.fn(),
}));

import { correctLabResultForPatient } from "@/domain/lab/lab-correct-result.service";
import { appendRawResultVersion } from "@/domain/lab/lab-raw-results.service";

describe("correctLabResultForPatient", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (ops: unknown[]) => {
      for (const op of ops) await op;
    });
    prismaMock.patientRef.findFirst.mockResolvedValue({ id: "p-1" });
  });

  it("rejects non-conflict raw rows", async () => {
    prismaMock.labRawResult.findFirst.mockResolvedValue({
      id: "raw-1",
      patientRefId: "p-1",
      distState: "PENDING",
      valueRaw: "12",
      valueNorm: "12",
      deviceCode: "HGB",
      unitRaw: null,
      observedAt: new Date(),
      lisDeviceId: null,
      deviceName: null,
      conflictLabResultId: null,
    });
    prismaMock.labResult.findFirst.mockResolvedValue({
      id: "lr-1",
      code: "HGB",
      value: "10",
      unit: null,
      labOrderItem: { labOrder: { id: "lo-1", status: "IN_PROGRESS" } },
    });

    await expect(
      correctLabResultForPatient({
        organizationId: "org-1",
        ref: "P-000001",
        body: {
          rawResultId: "raw-1",
          labResultId: "lr-1",
          reason: "valid reason",
          idempotencyKey: "idem-cor-1",
        },
        actorUserId: "u-1",
      }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("updates lab result when conflict raw is corrected with reason", async () => {
    prismaMock.labRawResult.findFirst
      .mockResolvedValueOnce({
        id: "raw-1",
        patientRefId: "p-1",
        distState: "CONFLICT",
        valueRaw: "12",
        valueNorm: "12",
        deviceCode: "HGB",
        unitRaw: null,
        observedAt: new Date(),
        lisDeviceId: null,
        deviceName: null,
        conflictLabResultId: "lr-1",
      })
      .mockResolvedValueOnce({ id: "raw-new", valueNorm: "12" });
    prismaMock.labResult.findFirst.mockResolvedValue({
      id: "lr-1",
      code: "HGB",
      value: "10",
      unit: null,
      labOrderItem: { labOrder: { id: "lo-1", status: "IN_PROGRESS" } },
    });
    (appendRawResultVersion as jest.Mock).mockResolvedValue({ id: "raw-new" });

    const res = await correctLabResultForPatient({
      organizationId: "org-1",
      ref: "P-000001",
      body: {
        rawResultId: "raw-1",
        labResultId: "lr-1",
        reason: "device repeat",
        idempotencyKey: "idem-cor-2",
      },
      actorUserId: "u-1",
    });

    expect(res.labResultId).toBe("lr-1");
    expect(prismaMock.labResult.update).toHaveBeenCalled();
    expect(appendRawResultVersion).toHaveBeenCalledWith(
      expect.objectContaining({ editReason: "device repeat" }),
    );
  });
});