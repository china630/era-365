import { createHash } from "node:crypto";

const prismaMock = {
  patientRef: { findFirst: jest.fn() },
  labSpecimen: { findFirst: jest.fn() },
  labOrder: { findFirst: jest.fn() },
  labRawResult: {
    createMany: jest.fn(),
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  labDistributionJob: { create: jest.fn() },
  $transaction: jest.fn(),
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));
jest.mock("@/domain/patient/patient-ref-code", () => ({
  isClinicPatientRefCode: (c: string) => /^P-\d{6,}$/i.test(c),
  legacyRefCodeToExternalRef: () => null,
}));
jest.mock("@/domain/lab/lab-distributor.service", () => ({
  processDueDistributionJobs: jest.fn(),
  distributeForPatient: jest.fn(),
}));

import { buildRawResultDedupeKey, storeRawResults } from "@/domain/lab/lab-raw-results.service";

describe("buildRawResultDedupeKey", () => {
  it("dedupes manual idempotency keys", () => {
    const line = {
      organizationId: "org-1",
      source: "MANUAL" as const,
      deviceCode: "HGB",
      valueRaw: "14",
      observedAt: new Date("2026-12-04T10:00:00Z"),
      idempotencyKey: "manual-1",
    };
    const key = buildRawResultDedupeKey(line);
    const expected = createHash("sha256").update("org-1|manual|manual-1|HGB").digest("hex");
    expect(key).toBe(expected);
  });
});

describe("storeRawResults", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.labRawResult.createMany.mockResolvedValue({ count: 1 });
    prismaMock.labRawResult.findMany.mockResolvedValue([{ id: "raw-1", patientRefId: "p1", dedupeKey: "k1" }]);
    prismaMock.labDistributionJob.create.mockResolvedValue({});
  });

  it("stores UNMATCHED when patient unknown", async () => {
    prismaMock.patientRef.findFirst.mockResolvedValue(null);
    const result = await storeRawResults([
      {
        organizationId: "org-1",
        source: "INSTRUMENT",
        deviceCode: "WBC",
        valueRaw: "5.5",
        observedAt: new Date(),
        patientIdRaw: "999999",
      },
    ]);
    expect(result.accepted).toBe(1);
    expect(prismaMock.labRawResult.createMany).toHaveBeenCalled();
    const stored = prismaMock.labRawResult.createMany.mock.calls[0][0].data[0];
    expect(stored.rawFrame).toBeNull();
  });

  it("stores the analyzer clock in rawFrame when observedAt was replaced", async () => {
    prismaMock.patientRef.findFirst.mockResolvedValue(null);
    const deviceObservedAt = "2029-06-01T06:15:00.000Z";
    await storeRawResults([
      {
        organizationId: "org-1",
        source: "INSTRUMENT",
        deviceCode: "WBC",
        valueRaw: "6.1",
        observedAt: new Date("2026-12-10T08:00:00.000Z"),
        deviceObservedAt,
        patientIdRaw: "999999",
      },
    ]);
    const stored = prismaMock.labRawResult.createMany.mock.calls[0][0].data[0];
    expect(stored.observedAt.toISOString()).toBe("2026-12-10T08:00:00.000Z");
    expect(JSON.parse(stored.rawFrame)).toEqual({ deviceObservedAt });
  });

  it("does not insert or enqueue when the same message was stored under the connector key", async () => {
    const observedAt = new Date("2026-12-07T08:00:00Z");
    const line = {
      organizationId: "org-1",
      source: "INSTRUMENT" as const,
      connectorId: "conn-1",
      lisDeviceId: "dev-m",
      sampleKey: "002767",
      deviceCode: "WBC",
      valueRaw: "5.1",
      observedAt,
      patientIdRaw: "P-000111",
    };
    const legacy = buildRawResultDedupeKey({ ...line, lisDeviceId: null });
    prismaMock.patientRef.findFirst.mockResolvedValue({ id: "pat-1" });
    prismaMock.labRawResult.findMany.mockImplementation(async (args: { where?: { dedupeKey?: { in?: string[] } } }) => {
      const keys = args?.where?.dedupeKey?.in ?? [];
      if (keys.includes(legacy)) return [{ id: "old", dedupeKey: legacy, patientRefId: "pat-1" }];
      return [];
    });
    const result = await storeRawResults([line]);
    expect(result.accepted).toBe(0);
    expect(result.duplicates).toBe(1);
    expect(result.ids).toEqual([]);
    expect(prismaMock.labRawResult.createMany).not.toHaveBeenCalled();
    expect(prismaMock.labDistributionJob.create).not.toHaveBeenCalled();
  });

  it("does not insert a resend that has no lisDeviceId after backfill stored the device key", async () => {
    const observedAt = new Date("2026-12-07T08:00:00Z");
    const line = {
      organizationId: "org-1",
      source: "INSTRUMENT" as const,
      connectorId: "conn-1",
      sampleKey: "002767",
      deviceCode: "WBC",
      valueRaw: "5.1",
      observedAt,
      patientIdRaw: "P-000111",
    };
    const deviceKey = buildRawResultDedupeKey({ ...line, lisDeviceId: "dev-m" });
    prismaMock.patientRef.findFirst.mockResolvedValue({ id: "pat-1" });
    prismaMock.labRawResult.findMany.mockImplementation(async (args: { where?: { OR?: unknown[] } }) => {
      if (args?.where?.OR) return [{ id: "backfilled", dedupeKey: deviceKey }];
      return [];
    });
    const result = await storeRawResults([line]);
    expect(result.accepted).toBe(0);
    expect(result.duplicates).toBe(1);
    expect(prismaMock.labRawResult.createMany).not.toHaveBeenCalled();
    expect(prismaMock.labDistributionJob.create).not.toHaveBeenCalled();
  });
});