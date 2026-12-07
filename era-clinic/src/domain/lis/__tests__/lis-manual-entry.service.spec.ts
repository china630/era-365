import { readFileSync } from "node:fs";
import path from "node:path";

const prismaMock = {
  lisCodeMap: { findMany: jest.fn() },
  labSpecimen: { findFirst: jest.fn(), findMany: jest.fn() },
  labOrder: { findMany: jest.fn() },
  patientRef: { findFirst: jest.fn(), findMany: jest.fn() },
  diagnosticService: { findMany: jest.fn() },
};

jest.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { isManualAnalyte, lookupManualEntry } from "@/domain/lis/lis-manual-entry.service";

describe("manual analyte coverage", () => {
  it("treats an analyte as manual only when no analyzer map covers it", () => {
    const covered = new Set(["GLU"]);
    expect(isManualAnalyte("GLU", covered)).toBe(false);
    expect(isManualAnalyte("color", covered)).toBe(true);
  });

  it("does not hardcode a urinalysis panel", () => {
    const src = readFileSync(path.join(__dirname, "../lis-manual-entry.service.ts"), "utf8");
    expect(src.toLowerCase()).not.toContain("urobilinogen");
    expect(src.toLowerCase()).not.toContain("specific gravity");
  });
});

describe("lookupManualEntry", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.lisCodeMap.findMany.mockResolvedValue([{ analyteCode: "GLU" }]);
    prismaMock.labSpecimen.findFirst.mockResolvedValue({ labOrderId: "ord-1" });
    prismaMock.labOrder.findMany.mockResolvedValue([
      {
        id: "ord-1",
        status: "COLLECTED",
        patientRef: { refCode: "P-000123" },
        specimens: [{ id: "sp-1", barcode: "0000123455" }],
        items: [
          {
            id: "item-1",
            serviceCode: "UA",
            diagnosticService: {
              code: "UA",
              titleEn: "Urinalysis",
              titleRu: "ОАМ",
              titleAz: "OAM",
              analytes: [
                {
                  code: "GLU",
                  unit: "mmol/L",
                  labelEn: "Glucose",
                  labelRu: "Глюкоза",
                  labelAz: "Qlükoza",
                  refMin: "0",
                  refMax: "0",
                  section: null,
                  valueType: "NUMERIC",
                  sortOrder: 1,
                  valueOptions: [],
                },
                {
                  code: "COLOR",
                  unit: null,
                  labelEn: "Color",
                  labelRu: "Цвет",
                  labelAz: "Rəng",
                  refMin: null,
                  refMax: null,
                  section: "phys",
                  valueType: "QUALITATIVE",
                  sortOrder: 2,
                  valueOptions: [
                    { code: "YELLOW", labelEn: "Yellow", labelRu: "Жёлтый", labelAz: "Sarı", sortOrder: 1 },
                  ],
                },
              ],
            },
          },
        ],
      },
    ]);
    prismaMock.diagnosticService.findMany.mockResolvedValue([
      {
        code: "UA",
        titleEn: "Urinalysis",
        titleRu: "ОАМ",
        titleAz: "OAM",
        sortOrder: 1,
        analytes: [
          {
            code: "COLOR",
            unit: null,
            labelEn: "Color",
            labelRu: "Цвет",
            labelAz: "Rəng",
            refMin: null,
            refMax: null,
            section: null,
            valueType: "QUALITATIVE",
            sortOrder: 1,
            valueOptions: [],
          },
        ],
      },
    ]);
  });

  it("returns only analytes that are not on an analyzer, plus catalog panels", async () => {
    const res = await lookupManualEntry("org-1", { barcode: "0000123455" });
    expect(res.orders).toHaveLength(1);
    expect(res.orders[0]?.manualTests.map((t) => t.analyteCode)).toEqual(["COLOR"]);
    expect(res.orders[0]?.manualTests[0]?.options[0]?.code).toBe("YELLOW");
    expect(res.panels[0]?.analytes.map((a) => a.analyteCode)).toEqual(["COLOR"]);
    expect(res.orders[0]?.patientRef).toBe("P-000123");
  });
});
