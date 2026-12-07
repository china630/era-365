const prismaMock = {
  labRawResult: {
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  $transaction: jest.fn(),
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));
jest.mock("@/domain/lab/lab-distributor.service", () => ({
  processDueDistributionJobs: jest.fn(),
  distributeForPatient: jest.fn(),
}));
jest.mock("@/domain/lab/lab-distribution-enqueue.service", () => ({
  enqueueDistribution: jest.fn(),
}));

import { appendRawResultVersion } from "@/domain/lab/lab-raw-results.service";
import { labResultsPreservePublication } from "@/lib/lab-order-status-gates";

describe("lab order Düzəlt buffer correction", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof prismaMock) => unknown) =>
      fn(prismaMock),
    );
  });

  it("keeps COMPLETED/PUBLISHED on the preservePublication gate", () => {
    expect(labResultsPreservePublication("COMPLETED")).toBe(true);
    expect(labResultsPreservePublication("PUBLISHED")).toBe(true);
    expect(labResultsPreservePublication("RESULT_READY")).toBe(false);
  });

  it("appendRawResultVersion supersedes the current head", async () => {
    prismaMock.labRawResult.findFirst.mockResolvedValue({
      id: "raw-old",
      valueRaw: "10",
      originRawResultId: "raw-old",
      lisDeviceId: null,
      deviceName: "Mindray",
      labOrderIdHint: "lo-1",
      analyteCode: "HGB",
      unitRaw: "g/dL",
    });
    prismaMock.labRawResult.findUnique.mockResolvedValue(null);
    prismaMock.labRawResult.create.mockResolvedValue({ id: "raw-new" });
    prismaMock.labRawResult.update.mockResolvedValue({});

    const result = await appendRawResultVersion({
      organizationId: "org-1",
      patientRefId: "p-1",
      deviceCode: "HGB",
      valueRaw: "11",
      editedByUserId: "user-1",
      labOrderIdHint: "lo-1",
    });

    expect(result.duplicate).toBe(false);
    expect(result.supersededId).toBe("raw-old");
    expect(prismaMock.labRawResult.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          patientRefId: "p-1",
          deviceCode: "HGB",
          labOrderIdHint: "lo-1",
          supersededAt: null,
        }),
      }),
    );
    expect(prismaMock.labRawResult.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "raw-old" },
        data: expect.objectContaining({ supersededById: "raw-new" }),
      }),
    );
  });

  it("does not treat another order's head as a duplicate when the lookup is scoped", async () => {
    prismaMock.labRawResult.findFirst.mockResolvedValue(null);
    prismaMock.labRawResult.findUnique.mockResolvedValue(null);
    prismaMock.labRawResult.create.mockResolvedValue({ id: "raw-other-order" });
    prismaMock.labRawResult.update.mockResolvedValue({});

    const result = await appendRawResultVersion({
      organizationId: "org-1",
      patientRefId: "p-1",
      deviceCode: "HGB",
      valueRaw: "10",
      editedByUserId: "user-1",
      labOrderIdHint: "lo-2",
    });

    expect(result.duplicate).toBe(false);
    expect(prismaMock.labRawResult.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ labOrderIdHint: "lo-2" }),
      }),
    );
    expect(prismaMock.labRawResult.create).toHaveBeenCalled();
  });
});