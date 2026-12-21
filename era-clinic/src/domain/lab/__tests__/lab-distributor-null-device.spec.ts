const updates: Array<{ where: { id: string }; data: Record<string, unknown> }> = [];

const prismaMock: {
  $transaction: jest.Mock;
  $executeRaw: jest.Mock;
  labOrder: { findFirst: jest.Mock; findMany: jest.Mock };
  labRawResult: { findMany: jest.Mock; update: jest.Mock };
  patientRef: { findFirst: jest.Mock };
  lisDevice: { findFirst: jest.Mock };
  lisCodeMap: { findFirst: jest.Mock };
  instrumentAnalyteAlias: { findMany: jest.Mock };
  analyteDictionary: { findUnique: jest.Mock };
} = {
  $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(prismaMock)),
  $executeRaw: jest.fn().mockResolvedValue(1),
  labOrder: {
    findFirst: jest.fn().mockResolvedValue(null),
    findMany: jest.fn().mockResolvedValue([]),
  },
  labRawResult: {
    findMany: jest.fn(),
    update: jest.fn(async (args: { where: { id: string }; data: Record<string, unknown> }) => {
      updates.push(args);
      return {};
    }),
  },
  patientRef: { findFirst: jest.fn().mockResolvedValue({ id: "pat-1" }) },
  lisDevice: { findFirst: jest.fn() },
  lisCodeMap: { findFirst: jest.fn().mockResolvedValue(null) },
  instrumentAnalyteAlias: { findMany: jest.fn().mockResolvedValue([]) },
  analyteDictionary: { findUnique: jest.fn().mockResolvedValue(null) },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@/lib/satellite-audit", () => ({ recordClinicAudit: jest.fn() }));

import { distributeForPatient } from "@/domain/lab/lab-distributor.service";

const pending = {
  id: "raw-null",
  organizationId: "org-1",
  patientRefId: "pat-1",
  source: "INSTRUMENT",
  connectorId: "conn-1",
  lisDeviceId: null as string | null,
  deviceName: "mythic-18-tcp",
  deviceCode: "ZZZNOTREAL",
  valueRaw: "1",
  observedAt: new Date("2026-12-07T08:00:00Z"),
  receivedAt: new Date("2026-12-07T08:00:00Z"),
  supersededAt: null,
  distState: "PENDING",
  unitConverted: false,
  sampleKey: "002767",
};

describe("distributeForPatient with a null lisDeviceId", () => {
  beforeEach(() => {
    updates.length = 0;
    jest.clearAllMocks();
    prismaMock.labRawResult.findMany.mockResolvedValue([{ ...pending }]);
    prismaMock.patientRef.findFirst.mockResolvedValue({ id: "pat-1" });
    prismaMock.labOrder.findFirst.mockResolvedValue(null);
    prismaMock.lisCodeMap.findFirst.mockResolvedValue(null);
    prismaMock.instrumentAnalyteAlias.findMany.mockResolvedValue([]);
    prismaMock.analyteDictionary.findUnique.mockResolvedValue(null);
  });

  it("recognises the listener by connector and name instead of bouncing to NO_DEVICE", async () => {
    prismaMock.lisDevice.findFirst.mockResolvedValue({
      id: "dev-m",
      vendor: "Orphee",
      model: "Mythic 18",
      protocol: "mythic-c2",
      deviceTypeId: "orphee.mythic18",
    });

    await distributeForPatient("org-1", "pat-1");

    expect(updates.some((u) => u.data.lisDeviceId === "dev-m")).toBe(true);
    const reasons = updates.map((u) => u.data.distReason);
    expect(reasons).not.toContain("NO_DEVICE");
    expect(reasons).toContain("NO_CODE_MAP");
  });

  it("leaves the row UNRECOGNIZED/NO_DEVICE when no listener of that name exists", async () => {
    prismaMock.lisDevice.findFirst.mockResolvedValue(null);

    await distributeForPatient("org-1", "pat-1");

    expect(updates).toEqual([
      expect.objectContaining({
        where: { id: "raw-null" },
        data: { distState: "UNRECOGNIZED", distReason: "NO_DEVICE" },
      }),
    ]);
  });
});
