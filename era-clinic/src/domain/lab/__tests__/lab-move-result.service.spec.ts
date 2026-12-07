const prismaMock = {
  labRawResult: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
    delete: jest.fn(),
  },
  labResult: { update: jest.fn() },
  patientRef: { findFirst: jest.fn() },
};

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
    prismaMock.labRawResult.findUnique.mockResolvedValue(null);
    prismaMock.labRawResult.update.mockResolvedValue({});
    prismaMock.labRawResult.create.mockResolvedValue({ id: "raw-2" });
    prismaMock.labResult.update.mockResolvedValue({});
    prismaMock.patientRef.findFirst.mockResolvedValue({ id: "pat-right", refCode: "P-000222" });
  });

  it("marks the wrong patient recalled and copies the value, without deleting", async () => {
    const res = await recallAndMoveRawResult({
      organizationId: "org-1",
      rawResultId: "raw-1",
      patientRefCode: "P-000222",
      reason: "wrong patient on the analyzer",
      actorUserId: "user-1",
      idempotencyKey: "move-raw-1",
    });
    expect(res.recalledId).toBe("raw-1");
    expect(res.createdId).toBe("raw-2");
    expect(prismaMock.labRawResult.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ distState: "RECALLED" }),
      }),
    );
    expect(prismaMock.labResult.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ recallReason: "wrong patient on the analyzer" }),
      }),
    );
    expect(prismaMock.labRawResult.delete).not.toHaveBeenCalled();
    expect(prismaMock.labRawResult.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ patientRefId: "pat-right", valueRaw: "5.1", distState: "PENDING" }),
      }),
    );
    expect(recordClinicAudit).toHaveBeenCalled();
  });
});

describe("releaseRawResultToUnmatched", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.labRawResult.findFirst.mockResolvedValue(prev);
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
