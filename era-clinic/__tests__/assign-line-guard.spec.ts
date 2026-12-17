jest.mock("@/lib/prisma", () => ({
  prisma: {
    procedureType: { findMany: jest.fn() },
    patientContraindication: { findMany: jest.fn() },
    physioSite: { findMany: jest.fn() },
    physioListItem: { findFirst: jest.fn() },
  },
}));

jest.mock("@/domain/settings/scheduling-settings", () => ({
  getSchedulingSettings: jest.fn(async () => ({
    defaultBathMode: "3",
    bathDayModesJson: null,
  })),
  defaultBathModeFromSettings: (settings: { defaultBathMode?: string }) =>
    settings.defaultBathMode || "3",
}));

import { prisma } from "@/lib/prisma";
import {
  applyAssignLineGuards,
  AssignLineGuardError,
  normalizeApplyMode,
  type GuardedAssignLine,
} from "../src/domain/sanatorium/assign-line-guard";

const ORG = "test-org";
const FOUR = "SVC-4-KAMERALI-HIDROQALVANIZASIYA";
const FOUR_NAME = "4 kameralı hidroqalvanizasiya";

type TypeRow = {
  code: string;
  name: string;
  active: boolean;
  bodyPart: string | null;
  allowedSiteCodes: string[];
  physioOrderFields: string[];
};

function typeRow(over: Partial<TypeRow> = {}): TypeRow {
  return {
    code: FOUR,
    name: FOUR_NAME,
    active: true,
    bodyPart: "ARM_LEFT",
    allowedSiteCodes: [],
    physioOrderFields: ["LATERALITY"],
    ...over,
  };
}

function siteRow(id: string, code: string, laterality = false) {
  return {
    id,
    code,
    organizationId: ORG,
    active: true,
    laterality,
    coarse: ["ARM_LEFT"],
  };
}

describe("normalizeApplyMode", () => {
  it("drops TOGETHER when one site is selected", () => {
    expect(normalizeApplyMode(1, "TOGETHER", false)).toBeNull();
  });

  it("drops TOGETHER when no site is selected (naftalan bath, hidden picker)", () => {
    expect(normalizeApplyMode(0, "TOGETHER", false)).toBeNull();
  });

  it("drops a stale TURN when one site is selected", () => {
    expect(normalizeApplyMode(1, "TURN", false)).toBeNull();
    expect(normalizeApplyMode(1, "TURN", true)).toBeNull();
  });

  it("still refuses an invalid value, also below two sites", () => {
    expect(() => normalizeApplyMode(1, "BOTH", false)).toThrow(AssignLineGuardError);
    try {
      normalizeApplyMode(2, "BOTH", false);
    } catch (err) {
      expect((err as AssignLineGuardError).code).toBe("SITE_APPLY_MODE");
    }
  });

  it("keeps the mode rules for two or more sites", () => {
    expect(normalizeApplyMode(2, "TURN", false)).toBe("TURN");
    expect(normalizeApplyMode(2, null, false)).toBe("TOGETHER");
    expect(() => normalizeApplyMode(2, "TURN", true)).toThrow(AssignLineGuardError);
  });
});

describe("applyAssignLineGuards physio field drift", () => {
  let catalog: TypeRow;

  beforeEach(() => {
    catalog = typeRow();
    jest.clearAllMocks();
    (prisma.procedureType.findMany as jest.Mock).mockImplementation(
      async (args: { where: { code: { in: string[] } } }) =>
        args.where.code.in.includes(catalog.code) ? [catalog] : [],
    );
    (prisma.patientContraindication.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.physioSite.findMany as jest.Mock).mockImplementation(
      async (args: { where: { id: { in: string[] } } }) => {
        const wanted = new Set(args.where.id.in);
        return [
          siteRow("chamber", "ZONE-FOUR-CHAMBER", false),
          siteRow("knee", "ZONE-KNEE", true),
          siteRow("head", "ZONE-HEAD", false),
        ].filter((row) => wanted.has(row.id));
      },
    );
    (prisma.physioListItem.findFirst as jest.Mock).mockImplementation(
      async (args: { where: { id: string } }) => {
        if (args.where.id === "sub-1") {
          return { id: "sub-1", listKind: "SUBSTANCE", active: true };
        }
        return null;
      },
    );
  });

  async function run(line: GuardedAssignLine) {
    await applyAssignLineGuards("ep-1", [line]);
    return line;
  }

  async function expectCode(line: GuardedAssignLine, code: string) {
    try {
      await applyAssignLineGuards("ep-1", [line]);
      throw new Error(`expected ${code}`);
    } catch (err) {
      if (err instanceof Error && err.message === `expected ${code}`) throw err;
      expect(err).toBeInstanceOf(AssignLineGuardError);
      expect((err as AssignLineGuardError).code).toBe(code);
      expect((err as AssignLineGuardError).status).toBe(400);
    }
  }

  it("accepts SUBSTANCE_OR_ADDITIVE when the DB list is a stale LATERALITY-only row", async () => {
    const byId = await run({
      procedureCode: FOUR,
      qty: 1,
      physioFields: { substanceId: "sub-1" },
    });
    expect(byId.physioFields).toMatchObject({ substanceId: "sub-1" });
    const byText = await run({
      procedureCode: FOUR,
      qty: 1,
      physioFields: { substanceText: "naftalan" },
    });
    expect(byText.physioFields).toMatchObject({ substanceText: "naftalan" });
  });

  it("keeps an admin extra that the gate does not infer", async () => {
    catalog = typeRow({ physioOrderFields: ["LATERALITY", "INTENSITY"] });
    const line = await run({
      procedureCode: FOUR,
      qty: 1,
      physioFields: { intensity: "LIGHT" },
    });
    expect(line.physioFields).toMatchObject({ intensity: "LIGHT" });
  });

  it("rejects an unknown key and a field outside the union with PHYSIO_FIELDS", async () => {
    await expectCode(
      { procedureCode: FOUR, qty: 1, physioFields: { forged: true } },
      "PHYSIO_FIELDS",
    );
    await expectCode(
      { procedureCode: FOUR, qty: 1, physioFields: { amplipulsWorkKind: "I" } },
      "PHYSIO_FIELDS",
    );
  });

  it("rejects laterality when neither the DB row nor the gate allows it", async () => {
    catalog = typeRow({ physioOrderFields: [] });
    await expectCode(
      {
        procedureCode: FOUR,
        qty: 1,
        siteIds: ["knee"],
        siteLaterality: { knee: "LEFT" },
      },
      "SITE_LATERALITY",
    );
  });

  it("accepts laterality stored on the type and rejects it on a site that has none", async () => {
    const kept = await run({
      procedureCode: FOUR,
      qty: 1,
      siteIds: ["knee"],
      siteLaterality: { knee: "LEFT" },
    });
    expect(kept.siteLaterality).toEqual({ knee: "LEFT" });
    await expectCode(
      {
        procedureCode: FOUR,
        qty: 1,
        siteIds: ["chamber"],
        siteLaterality: { chamber: "RIGHT" },
      },
      "SITE_LATERALITY",
    );
  });

  it("keeps DAY_BLOCK from the gate when the DB row omitted it", async () => {
    catalog = typeRow({
      code: "SVC-NAFTALAN-VANNASI-QADIN",
      name: "Naftalan vannası (Qadın)",
      physioOrderFields: ["LATERALITY"],
      bodyPart: "FULL_BODY",
    });
    const line = await run({
      procedureCode: catalog.code,
      qty: 1,
      physioFields: { dayBlock: "5" },
    });
    expect(line.physioFields).toMatchObject({ dayBlock: "5" });
  });

  it("drops a client DAY_BLOCK when the union does not allow it and stamps the default", async () => {
    const line = await run({
      procedureCode: FOUR,
      qty: 1,
      physioFields: { dayBlock: "5" },
    });
    expect(line.physioFields).toMatchObject({ dayBlock: "3" });
    expect(line.physioFields).not.toMatchObject({ dayBlock: "5" });
  });

  it("keeps DAY_BLOCK when SatAdmin added it and the gate does not", async () => {
    catalog = typeRow({
      code: "SVC-PARAFINOTERAPIYA-ASAGI-ETRAF",
      name: "Parafinoterapiya (aşağı ətraf)",
      physioOrderFields: ["DAY_BLOCK"],
      bodyPart: "LEG_LEFT",
    });
    const line = await run({
      procedureCode: catalog.code,
      qty: 1,
      physioFields: { dayBlock: "ALTERNATING" },
    });
    expect(line.physioFields).toMatchObject({ dayBlock: "ALTERNATING" });
  });

  it("rejects a DAY_BLOCK value the catalog does not know", async () => {
    catalog = typeRow({
      code: "SVC-NAFTALAN-VANNASI-QADIN",
      name: "Naftalan vannası (Qadın)",
      physioOrderFields: [],
    });
    await expectCode(
      {
        procedureCode: catalog.code,
        qty: 1,
        physioFields: { dayBlock: "NOPE" },
      },
      "PHYSIO_FIELDS",
    );
  });

  it("accepts a gate site missing from a stale allowlist and still rejects a foreign zone", async () => {
    catalog = typeRow({ allowedSiteCodes: ["ZONE-KNEE"] });
    const chamber = await run({
      procedureCode: FOUR,
      qty: 1,
      siteIds: ["chamber"],
    });
    expect(chamber.siteIds).toEqual(["chamber"]);
    await expectCode(
      { procedureCode: FOUR, qty: 1, siteIds: ["head"] },
      "SITE_NOT_ALLOWED",
    );
  });

  it("leaves an empty site allowlist unrestricted", async () => {
    const line = await run({
      procedureCode: FOUR,
      qty: 1,
      siteIds: ["head"],
    });
    expect(line.siteIds).toEqual(["head"]);
  });
});
