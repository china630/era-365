const prismaMock = {
  labRawResult: {
    groupBy: jest.fn(),
    findMany: jest.fn(),
  },
  labOrder: { findMany: jest.fn() },
  patientRef: { findMany: jest.fn() },
  lisDevice: { findMany: jest.fn() },
};

function mockIndexQueries() {
  prismaMock.labOrder.findMany
    .mockResolvedValueOnce([])
    .mockResolvedValue([]);
  prismaMock.labRawResult.findMany
    .mockResolvedValueOnce([])
    .mockResolvedValue([]);
}

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
jest.mock("@era/satellite-kit/time", () => {
  const actual = jest.requireActual<typeof import("@era/satellite-kit/time")>("@era/satellite-kit/time");
  return {
    ...actual,
    bakuDayBounds: (ymd: string) => ({
      start: new Date(`${ymd}T00:00:00.000Z`),
      end: new Date(`${ymd}T23:59:59.999Z`),
    }),
    todayBakuYmd: () => "2026-12-12",
  };
});

import {
  listPatientBoardIndex,
  UNKNOWN_LIS_DEVICE_DISPLAY_NAME,
} from "@/domain/lab/lab-patient-board.service";

describe("listPatientBoardIndex", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.lisDevice.findMany.mockResolvedValue([]);
  });

  it("includes only patients with raw results for the day, not open-order-only patients", async () => {
    const receivedAt = new Date("2026-12-04T12:00:00Z");
    prismaMock.labRawResult.groupBy
      .mockResolvedValueOnce([
        { patientRefId: "patient-with-raw", _max: { receivedAt }, _count: { _all: 3 } },
      ])
      .mockResolvedValueOnce([]);
    mockIndexQueries();
    prismaMock.labOrder.findMany.mockReset();
    prismaMock.labOrder.findMany
      .mockResolvedValueOnce([
      {
        id: "order-open-only",
        patientRefId: "patient-order-only",
        testCode: "CBC",
        status: "ORDERED",
        createdAt: new Date(),
        items: [],
      },
      {
        id: "order-for-raw",
        patientRefId: "patient-with-raw",
        testCode: "CBC",
        status: "IN_PROGRESS",
        createdAt: new Date(),
        items: [{ serviceCode: "LAB-CBC", diagnosticService: { code: "LAB-CBC", titleEn: "CBC", titleRu: "CBC", titleAz: "CBC" } }],
      },
    ])
      .mockResolvedValueOnce([])
      .mockResolvedValue([]);
    prismaMock.labRawResult.findMany.mockReset();
    prismaMock.labRawResult.findMany
      .mockResolvedValueOnce([
        {
          patientRefId: "patient-with-raw",
          deviceCode: "WBC",
          analyteCode: "WBC",
          deviceName: "Hematology",
          lisDeviceId: null,
        },
      ])
      .mockResolvedValueOnce([]);
    prismaMock.patientRef.findMany.mockResolvedValue([
      { id: "patient-with-raw", refCode: "P-000042", fullName: "Test Patient" },
    ]);

    const rows = await listPatientBoardIndex({
      organizationId: "org-1",
      date: "2026-12-04",
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]?.patientRefId).toBe("patient-with-raw");
    expect(rows[0]?.openOrderCount).toBe(1);
    expect(rows[0]?.testCount).toBe(1);
    expect(rows[0]?.panelsStatus).toEqual({ waiting: 0, partial: 0, ready: 0, sent: 0 });
    expect(prismaMock.patientRef.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: { in: ["patient-with-raw"] },
        }),
      }),
    );
  });

  it("dedupes testCount by analyte+device and uses unknown device label when unnamed", async () => {
    const receivedAt = new Date("2026-12-04T12:00:00Z");
    prismaMock.labRawResult.groupBy
      .mockResolvedValueOnce([
        { patientRefId: "p1", _max: { receivedAt }, _count: { _all: 4 } },
      ])
      .mockResolvedValueOnce([]);
    prismaMock.labOrder.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValue([]);
    prismaMock.labRawResult.findMany.mockResolvedValueOnce([
      {
        patientRefId: "p1",
        deviceCode: "DEV1",
        analyteCode: "GLU",
        deviceName: null,
        lisDeviceId: null,
      },
      {
        patientRefId: "p1",
        deviceCode: "DEV1",
        analyteCode: "GLU",
        deviceName: null,
        lisDeviceId: null,
      },
      {
        patientRefId: "p1",
        deviceCode: "DEV1",
        analyteCode: "CRP",
        deviceName: "Mindray",
        lisDeviceId: null,
      },
    ]).mockResolvedValueOnce([]).mockResolvedValue([]);
    prismaMock.patientRef.findMany.mockResolvedValue([
      { id: "p1", refCode: "P-1", fullName: "Patient One" },
    ]);

    const rows = await listPatientBoardIndex({
      organizationId: "org-1",
      date: "2026-12-04",
    });

    expect(rows[0]?.testCount).toBe(2);
    expect(rows[0]?.deviceNames).toEqual(
      expect.arrayContaining([UNKNOWN_LIS_DEVICE_DISPLAY_NAME, "Mindray"]),
    );
  });

  it("filters receivedAt across dateFrom..dateTo and ignores the analyzer clock", async () => {
    mockIndexQueries();
    prismaMock.labRawResult.groupBy.mockResolvedValue([]);
    await listPatientBoardIndex({
      organizationId: "org-1",
      dateFrom: "2026-12-11",
      dateTo: "2026-12-12",
      includeOpen: true,
    });
    const where = prismaMock.labRawResult.groupBy.mock.calls[0][0].where;
    expect(where.receivedAt).toEqual({
      gte: new Date("2026-12-11T00:00:00.000Z"),
      lt: new Date("2026-12-12T23:59:59.999Z"),
    });
    expect(where.observedAt).toBeUndefined();
    const openWhere = prismaMock.labOrder.findMany.mock.calls.at(-1)?.[0].where;
    expect(openWhere.createdAt).toEqual({ lt: new Date("2026-12-12T23:59:59.999Z") });
  });

  it("keeps a lone date as one day and extends dateFrom through today", async () => {
    mockIndexQueries();
    prismaMock.labRawResult.groupBy.mockResolvedValue([]);
    await listPatientBoardIndex({ organizationId: "org-1", date: "2026-12-11" });
    expect(prismaMock.labRawResult.groupBy.mock.calls[0][0].where.receivedAt.lt).toEqual(
      new Date("2026-12-11T23:59:59.999Z"),
    );

    jest.clearAllMocks();
    mockIndexQueries();
    prismaMock.labRawResult.groupBy.mockResolvedValue([]);
    prismaMock.lisDevice.findMany.mockResolvedValue([]);
    await listPatientBoardIndex({ organizationId: "org-1", dateFrom: "2026-12-11" });
    expect(prismaMock.labRawResult.groupBy.mock.calls[0][0].where.receivedAt).toEqual({
      gte: new Date("2026-12-11T00:00:00.000Z"),
      lt: new Date("2026-12-12T23:59:59.999Z"),
    });
  });
});