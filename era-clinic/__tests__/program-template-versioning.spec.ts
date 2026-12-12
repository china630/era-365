import {
  compositionChanged,
  contractMetaChanged,
  buildEntitlementSnapshot,
  dateOnlyString,
  isWithinValidity,
  membersMapFromSnapshot,
  normalizeProceduresForQuotaMode,
  parseDateOnly,
  parseEntitlementSnapshot,
  programTemplateCreateSchema,
  resolveMembersByBlock,
  validityChanged,
} from "@/domain/sanatorium/program-template-admin";
import {
  knotsWrittenForMode,
  seedMayRewriteFixedComposition,
} from "@/domain/sanatorium/program-template-mode";
import { resolveBlockQuotaTotal } from "@/lib/sanatorium-scheduler.service";

describe("program template versioning helpers", () => {
  const base = {
    procedures: [
      {
        procedureCode: "PHYSIO_POOL",
        procedureName: "Physio",
        quotaTotal: 27,
        kind: "PHYSIO" as const,
        sortOrder: 0,
      },
    ],
    quotaKnots: [{ nights: 10, procedureCode: "PHYSIO_POOL", qty: 27 }],
    blockMembers: [{ blockCode: "PHYSIO_POOL", procedureCode: "SVC-LASER" }],
  };

  it("compositionChanged is false when members/knots unchanged", () => {
    expect(
      compositionChanged(
        base,
        [
          {
            procedureCode: "PHYSIO_POOL",
            procedureName: "Physio",
            quotaTotal: 27,
            kind: "PHYSIO",
            sortOrder: 0,
            memberCodes: ["SVC-LASER"],
          },
        ],
        [{ nights: 10, procedureCode: "PHYSIO_POOL", qty: 27 }],
      ),
    ).toBe(false);
  });

  it("compositionChanged is true when membership grows", () => {
    expect(
      compositionChanged(
        base,
        [
          {
            procedureCode: "PHYSIO_POOL",
            procedureName: "Physio",
            quotaTotal: 27,
            kind: "PHYSIO",
            sortOrder: 0,
            memberCodes: ["SVC-LASER", "SVC-MAGNET"],
          },
        ],
        [{ nights: 10, procedureCode: "PHYSIO_POOL", qty: 27 }],
      ),
    ).toBe(true);
  });

  it("compositionChanged is true when block axes change", () => {
    expect(
      compositionChanged(
        {
          ...base,
          procedures: [
            {
              ...base.procedures[0],
              assignMode: "MANUAL",
              fulfillment: "PROCEDURE_ORDER",
              quotaBasis: "PER_NIGHTS",
              requiresDoctor: false,
            },
          ],
        },
        [
          {
            procedureCode: "PHYSIO_POOL",
            procedureName: "Physio",
            quotaTotal: 27,
            kind: "PHYSIO",
            sortOrder: 0,
            memberCodes: ["SVC-LASER"],
            assignMode: "AUTO_ON_OPEN",
            fulfillment: "PROCEDURE_ORDER",
            quotaBasis: "PER_NIGHTS",
            requiresDoctor: false,
          },
        ],
        [{ nights: 10, procedureCode: "PHYSIO_POOL", qty: 27 }],
      ),
    ).toBe(true);
  });

  it("snapshot includes block axes in fingerprint round-trip", () => {
    const snap = buildEntitlementSnapshot({
      templateId: "t1",
      code: "PKG-STANDART",
      version: 2,
      procedures: [
        {
          procedureCode: "CARDIO-ECG",
          procedureName: "ECG",
          quotaTotal: 1,
          kind: "LAB",
          sortOrder: 0,
          assignMode: "AUTO_ON_OPEN",
          fulfillment: "LAB_ORDER",
          quotaBasis: "PER_STAY",
          requiresDoctor: false,
        },
      ],
      knots: [{ nights: 10, procedureCode: "CARDIO-ECG", qty: 1 }],
      members: [],
    });
    expect(snap.procedures[0].assignMode).toBe("AUTO_ON_OPEN");
    expect(snap.procedures[0].fulfillment).toBe("LAB_ORDER");
    expect(snap.procedures[0].quotaBasis).toBe("PER_STAY");
  });

  it("contractMetaChanged detects name and nights window", () => {
    const existing = {
      name: "Standart",
      durationDays: 10,
      minNights: 7,
      maxNights: 21,
    };
    expect(contractMetaChanged(existing, {})).toBe(false);
    expect(contractMetaChanged(existing, { name: "Standart+" })).toBe(true);
    expect(contractMetaChanged(existing, { minNights: 5 })).toBe(true);
    expect(contractMetaChanged(existing, { maxNights: 21 })).toBe(false);
  });

  it("snapshot round-trip feeds membersMapFromSnapshot", () => {
    const snap = buildEntitlementSnapshot({
      templateId: "t1",
      code: "PKG-STANDART",
      version: 2,
      procedures: base.procedures,
      knots: base.quotaKnots,
      members: base.blockMembers,
    });
    const parsed = parseEntitlementSnapshot(snap);
    expect(parsed?.version).toBe(2);
    const map = membersMapFromSnapshot(parsed);
    expect(map.get("PHYSIO_POOL")).toEqual(["SVC-LASER"]);
  });

  it("resolveMembersByBlock prefers empty snapshot over live template members", () => {
    const snap = buildEntitlementSnapshot({
      templateId: "t1",
      code: "PKG-STANDART",
      version: 1,
      procedures: base.procedures,
      knots: base.quotaKnots,
      members: [],
    });
    const map = resolveMembersByBlock({
      entitlementSnapshot: snap,
      templateMembers: [{ blockCode: "PHYSIO_POOL", procedureCode: "SVC-LIVE" }],
    });
    expect(map.get("PHYSIO_POOL")).toBeUndefined();
    expect([...map.keys()]).toEqual([]);
  });
});

describe("program template quota modes stay independent", () => {
  const procedure = {
    procedureCode: "PHYSIO_POOL",
    procedureName: "Physio",
    quotaTotal: 8,
    kind: "PHYSIO" as const,
    blockQuotaMode: "DAILY_RATE" as const,
    quotaPerNight: 0.55,
    quotaPerWeek: 2,
    dailyUseCap: 1,
  };
  const knots = [{ nights: 10, procedureCode: "PHYSIO_POOL", qty: 8 }];

  it("creates either FIXED or DAILY_RATE and defaults an omitted mode to FIXED", () => {
    const fixed = programTemplateCreateSchema.parse({
      code: "PKG-FIXED",
      name: "Fixed",
      durationDays: 10,
      quotaMode: "FIXED",
    });
    const daily = programTemplateCreateSchema.parse({
      code: "PKG-DAILY",
      name: "Daily",
      durationDays: 10,
      quotaMode: "DAILY_RATE",
    });
    const omitted = programTemplateCreateSchema.parse({
      code: "PKG-OMIT",
      name: "Omit",
      durationDays: 10,
    });
    expect(fixed.quotaMode).toBe("FIXED");
    expect(daily.quotaMode).toBe("DAILY_RATE");
    expect(omitted.quotaMode).toBe("FIXED");
  });

  it("does not persist knots on a dynamic package or rates on a fixed package", () => {
    expect(knotsWrittenForMode("DAILY_RATE", knots, knots)).toEqual([]);
    expect(knotsWrittenForMode("FIXED", undefined, knots)).toEqual(knots);
    expect(knotsWrittenForMode("FIXED", [], knots)).toEqual([]);
    const fixedProcs = normalizeProceduresForQuotaMode([procedure], "FIXED");
    expect(fixedProcs[0].blockQuotaMode).toBeNull();
    expect(fixedProcs[0].quotaPerNight).toBeNull();
    expect(fixedProcs[0].quotaPerWeek).toBeNull();
    expect(fixedProcs[0].dailyUseCap).toBeNull();
    const dailyProcs = normalizeProceduresForQuotaMode([procedure], "DAILY_RATE");
    expect(dailyProcs[0].blockQuotaMode).toBe("DAILY_RATE");
    expect(dailyProcs[0].quotaPerNight).toBe(0.55);
  });

  it("refuses to let a re-seed rewrite a package already on DAILY_RATE", () => {
    expect(seedMayRewriteFixedComposition("DAILY_RATE")).toBe(false);
    expect(seedMayRewriteFixedComposition("FIXED")).toBe(true);
    expect(seedMayRewriteFixedComposition(null)).toBe(true);
    expect(seedMayRewriteFixedComposition(undefined)).toBe(true);
  });

  it("keeps a pinned FIXED snapshot on knot math after the live template is dynamic", () => {
    const snap = buildEntitlementSnapshot({
      templateId: "t-fixed",
      code: "PKG-STANDART",
      version: 3,
      quotaMode: "FIXED",
      procedures: [
        {
          procedureCode: "NAFTALAN_BATH",
          procedureName: "Bath",
          quotaTotal: 1,
          quotaBasis: "PER_NIGHTS",
          assignMode: "MANUAL",
          fulfillment: "PROCEDURE_ORDER",
          requiresDoctor: false,
        },
      ],
      knots: [
        { nights: 7, procedureCode: "NAFTALAN_BATH", qty: 5 },
        { nights: 14, procedureCode: "NAFTALAN_BATH", qty: 12 },
      ],
      members: [],
    });
    expect(snap.quotaMode).toBe("FIXED");
    expect(snap.knots).toHaveLength(2);
    const checkIn = new Date("2026-11-02T12:00:00+04:00");
    const checkOut = new Date("2026-11-12T12:00:00+04:00");
    expect(
      resolveBlockQuotaTotal({
        quotaMode: snap.quotaMode ?? "FIXED",
        countSunday: false,
        nights: 10,
        checkIn,
        endsOn: checkOut,
        procedure: snap.procedures[0],
        knots: snap.knots,
        minNights: 7,
        maxNights: 21,
      }),
    ).toBe(8);
  });
});

describe("program template validity window", () => {
  const day = (ymd: string) => parseDateOnly(ymd) as Date;

  it("treats blank and malformed dates as an open bound", () => {
    expect(parseDateOnly("")).toBeNull();
    expect(parseDateOnly(null)).toBeNull();
    expect(parseDateOnly("08.09.2026")).toBeNull();
    expect(dateOnlyString(day("2026-09-08"))).toBe("2026-09-08");
  });

  it("keeps legacy rows without bounds sellable", () => {
    expect(isWithinValidity({}, "2026-09-08")).toBe(true);
    expect(
      isWithinValidity({ effectiveFrom: day("2026-01-01"), effectiveTo: null }, "2026-09-08"),
    ).toBe(true);
  });

  it("includes both bounds and rejects outside days", () => {
    const row = { effectiveFrom: day("2026-09-08"), effectiveTo: day("2026-09-10") };
    expect(isWithinValidity(row, "2026-09-07")).toBe(false);
    expect(isWithinValidity(row, "2026-09-08")).toBe(true);
    expect(isWithinValidity(row, "2026-09-10")).toBe(true);
    expect(isWithinValidity(row, "2026-09-11")).toBe(false);
  });

  it("detects only real date moves (contract fields stay separate)", () => {
    const existing = { effectiveFrom: day("2026-09-08"), effectiveTo: null };
    expect(
      validityChanged(existing, { effectiveFrom: day("2026-09-08"), effectiveTo: null }),
    ).toBe(false);
    expect(
      validityChanged(existing, { effectiveFrom: day("2026-09-08"), effectiveTo: day("2026-12-31") }),
    ).toBe(true);
    expect(contractMetaChanged(
      { name: "Standart", durationDays: 10, minNights: 7, maxNights: 21 },
      {},
    )).toBe(false);
  });
});
