const prismaMock = {
  labRawResult: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
  },
  labResult: { update: jest.fn() },
  labDeviceResult: { update: jest.fn() },
  patientRef: { findFirst: jest.fn() },
  $transaction: jest.fn(),
};
prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof prismaMock) => Promise<unknown>) => fn(prismaMock));

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));
jest.mock("@/domain/lab/lab-distributor.service", () => ({
  distributeForPatient: jest.fn(),
}));

import { recallAndMoveRawResult, releaseRawResultToUnmatched } from "@/domain/lab/lab-move-result.service";
import { recordClinicAudit } from "@/lib/satellite-audit";

const prev = {
  id: "raw-1",
  organizationId: "org-1",
  source: "INSTRUMENT",
  distState: "DISTRIBUTED",
  patientRefId: "pat-wrong",
  labResultId: "lr-1",
  deviceCode: "WBC",
  valueRaw: "5.1",
  observedAt: new Date("2026-12-07T08:00:00Z"),
  sampleKey: "0000123455",
  lisDeviceId: "dev-1",
  connectorId: "c1",
  enteredByUserId: null,
  deviceName: "Mindray",
  vendor: null,
  model: null,
  firmware: null,
  protocol: "HL7",
  deviceObxName: null,
  analyteCode: "WBC",
  unitRaw: "10^9/L",
  refRaw: null,
  deviceFlagsJson: null,
  unitConverted: false,
  originRawResultId: null,
};

describe("recallAndMoveRawResult", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.labRawResult.findFirst.mockResolvedValue(prev);
    prismaMock.labRawResult.findMany.mockResolvedValue([
      prev,
      { ...prev, id: "raw-2", deviceCode: "RBC", labResultId: null },
      {
        ...prev,
        id: "raw-stored",
        deviceCode: "HGB",
        labResultId: null,
        distState: "STORED",
        labDeviceResultId: "ldr-1",
      },
      {
        ...prev,
        id: "raw-next-day",
        labResultId: null,
        observedAt: new Date("2026-12-09T08:00:00Z"),
        receivedAt: new Date("2026-12-09T08:00:00Z"),
      },
    ]);
    prismaMock.labRawResult.findUnique.mockResolvedValue(null);
    prismaMock.labRawResult.update.mockResolvedValue({});
    prismaMock.labRawResult.create.mockResolvedValue({ id: "raw-2" });
    prismaMock.labResult.update.mockResolvedValue({});
    prismaMock.labDeviceResult.update.mockResolvedValue({});
    prismaMock.patientRef.findFirst.mockResolvedValue({ id: "pat-right", refCode: "P-000222" });
  });

  it("moves every row of the sample in place and does not split the sample key", async () => {
    const res = await recallAndMoveRawResult({
      organizationId: "org-1",
      rawResultId: "raw-1",
      patientRefCode: "P-000222",
      reason: "wrong patient on the analyzer",
      actorUserId: "user-1",
      idempotencyKey: "move-raw-1",
    });
    expect(res.movedCount).toBe(3);
    expect(res.createdId).toBe("raw-1");
    expect(prismaMock.labRawResult.create).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).toHaveBeenCalled();
    const updatedIds = prismaMock.labRawResult.update.mock.calls.map((c: [{ where: { id: string } }]) => c[0].where.id);
    expect(updatedIds).not.toContain("raw-next-day");
    expect(prismaMock.labRawResult.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "raw-1" },
        data: expect.objectContaining({
          patientRefId: "pat-right",
          sampleKey: "0000123455",
          distState: "PENDING",
        }),
      }),
    );
    const sampleKeys = prismaMock.labRawResult.update.mock.calls.map(
      (c: [{ data: { sampleKey?: string } }]) => c[0].data.sampleKey,
    );
    expect(sampleKeys.every((k: string | undefined) => k === "0000123455" && !String(k).includes("|relink:"))).toBe(true);
    expect(prismaMock.labResult.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ recallReason: "wrong patient on the analyzer" }),
      }),
    );
    expect(prismaMock.labDeviceResult.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "ldr-1" },
        data: expect.objectContaining({ patientRefId: "pat-right" }),
      }),
    );
    expect(prismaMock.labRawResult.delete).not.toHaveBeenCalled();
    expect(recordClinicAudit).toHaveBeenCalled();
  });
});

describe("releaseRawResultToUnmatched", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.labRawResult.findFirst.mockResolvedValue(prev);
    prismaMock.labRawResult.findMany.mockResolvedValue([prev]);
    prismaMock.labRawResult.update.mockResolvedValue({});
    prismaMock.labResult.update.mockResolvedValue({});
  });

  it("keeps the row and marks wrong_sample", async () => {
    const res = await releaseRawResultToUnmatched({
      organizationId: "org-1",
      rawResultId: "raw-1",
      reason: "not this sample",
      actorUserId: "user-1",
    });
    expect(res.distState).toBe("UNMATCHED");
    expect(prismaMock.labRawResult.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ distState: "UNMATCHED", distReason: "wrong_sample" }),
      }),
    );
    expect(prismaMock.labRawResult.delete).not.toHaveBeenCalled();
  });
});
