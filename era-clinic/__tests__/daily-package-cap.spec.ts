import {
  inPackageCodesOnBakuDay,
  capsByBlock,
  packageBlockIsFull,
  packageDayIsFullForNewCode,
} from "@/domain/sanatorium/daily-package-cap";
import { transferQuotaCode } from "@/domain/sanatorium/package-assign-quota";
import {
  membershipsByProcedure,
  dailyCapForQuota,
  quotaForGuestDay,
  type EpisodeDailyCaps,
} from "@/domain/sanatorium/block-daily-cap";
import { evaluateCandidateSlot, type ScanOrder } from "@/lib/procedure-slot-scan";
import { parseBakuDateTime } from "@/lib/baku-day";

describe("daily package procedure cap", () => {
  const day = new Date("2026-09-09T10:00:00+04:00");

  it("defaults to 3 distinct in-package codes per Baku day", () => {
    const slots = [
      { code: "NAFTALAN", start: day, inPackage: true },
      { code: "PARAFFIN", start: day, inPackage: true },
      { code: "OZONE", start: day, inPackage: true },
      { code: "EXTRA-MASSAGE", start: day, inPackage: false },
    ];
    const codes = inPackageCodesOnBakuDay(slots, day);
    expect(codes.size).toBe(3);
    expect(
      packageDayIsFullForNewCode(codes, "AMPLIPULSE", 3),
    ).toBe(true);
    expect(packageDayIsFullForNewCode(codes, "OZONE", 3)).toBe(false);
  });

  it("does not count paid extras toward the package cap", () => {
    const slots = [
      { code: "NAFTALAN", start: day, inPackage: true },
      { code: "EXTRA-A", start: day, inPackage: false },
      { code: "EXTRA-B", start: day, inPackage: false },
    ];
    const codes = inPackageCodesOnBakuDay(slots, day);
    expect(
      packageDayIsFullForNewCode(codes, "PARAFFIN", 3),
    ).toBe(false);
  });
});

describe("package block daily cap", () => {
  const day = new Date("2026-10-19T05:00:00.000Z");

  it("fills the bath block and leaves physio open", () => {
    const slots = [
      { code: "SVC-NAFTALAN-VANNASI-QADIN", start: day, inPackage: true, quotaKey: "NAFTALAN" },
    ];
    expect(
      packageBlockIsFull({
        slots,
        day,
        candidateCode: "SVC-PHYSIO",
        quotaKey: "PHYSIO_POOL",
        cap: 3,
      }),
    ).toBe(false);
    expect(
      packageBlockIsFull({ slots, day, candidateCode: "SVC-BATH-2", quotaKey: "NAFTALAN", cap: 1 }),
    ).toBe(true);
    expect(
      packageBlockIsFull({
        slots,
        day,
        candidateCode: "SVC-NAFTALAN-VANNASI-QADIN",
        quotaKey: "NAFTALAN",
        cap: 1,
      }),
    ).toBe(false);
  });

  it("empty stored cap is one distinct procedure, whatever the block kind", () => {
    const caps = capsByBlock([
      { procedureCode: "PHYSIO_POOL", kind: "PHYSIO", dailyDistinctCap: null },
      { procedureCode: "PARAFFIN_POOL", dailyDistinctCap: null },
      { procedureCode: "NAFTALAN", dailyDistinctCap: null },
      { procedureCode: "SVC_MASAJ_POOL", kind: "CUSTOM", dailyDistinctCap: null },
    ]);
    expect(caps.get("PHYSIO_POOL")).toBe(1);
    expect(caps.get("PARAFFIN_POOL")).toBe(1);
    expect(caps.get("NAFTALAN")).toBe(1);
    expect(caps.get("SVC_MASAJ_POOL")).toBe(1);
  });

  it("uses the number stored on the block", () => {
    const caps = capsByBlock([
      { procedureCode: "PHYSIO_POOL", kind: "PHYSIO", dailyDistinctCap: 3 },
    ]);
    expect(caps.get("PHYSIO_POOL")).toBe(3);
  });

  it("bug 609: a substitute spends the replaced block, not its own", () => {
    const loaded = substituteCaps();
    const ozone = dailyCapForQuota(
      loaded,
      transferQuotaCode("PARAFFIN", "SVC-OZONTERAPIYA"),
      "SVC-OZONTERAPIYA",
    );
    const lymph = dailyCapForQuota(
      loaded,
      transferQuotaCode("PARAFFIN", "SVC-LIMFODRENAJ"),
      "SVC-LIMFODRENAJ",
    );
    expect(ozone).toEqual({ quotaKey: "PARAFFIN", dailyCap: 1, dailyUseCap: 1 });
    expect(lymph).toEqual({ quotaKey: "PARAFFIN", dailyCap: 1, dailyUseCap: 1 });
    expect(dailyCapForQuota(loaded, "PARAFFIN", "SVC-PARAFFIN")).toEqual({
      quotaKey: "PARAFFIN",
      dailyCap: 1,
      dailyUseCap: 1,
    });
    const substituteSeat = [
      { code: "SVC-OZONTERAPIYA", start: day, inPackage: true, quotaKey: ozone.quotaKey },
    ];
    expect(
      packageBlockIsFull({
        slots: substituteSeat,
        day,
        candidateCode: "SVC-LIMFODRENAJ",
        quotaKey: lymph.quotaKey,
        cap: lymph.dailyCap ?? 1,
      }),
    ).toBe(true);
    expect(
      packageBlockIsFull({
        slots: [{ code: "SVC-PARAFFIN", start: day, inPackage: true, quotaKey: "PARAFFIN" }],
        day,
        candidateCode: "SVC-LIMFODRENAJ",
        quotaKey: lymph.quotaKey,
        cap: 1,
      }),
    ).toBe(true);
    expect(
      packageBlockIsFull({
        slots: substituteSeat,
        day,
        candidateCode: "SVC-MASAJ",
        quotaKey: "FIZIO",
        cap: 2,
      }),
    ).toBe(false);
  });

  it("blocks the same substitute SKU twice on one day", () => {
    const start = parseBakuDateTime("2026-10-16", "10:00");
    const verdict = evaluateCandidateSlot({
      order: substituteOrder("SVC-OZONTERAPIYA"),
      slotStart: start,
      slotEnd: parseBakuDateTime("2026-10-16", "10:20"),
      packageCap: 8,
      closedYmds: new Set(),
      staffByTypeAndYmd: new Map([
        ["type-1|2026-10-16", [{ id: "nurse-1", fullName: "A", code: "N1" }]],
      ]),
      rules: [],
      rotationRules: [],
      compatibilityRules: [],
      patientSlots: [
        {
          code: "SVC-OZONTERAPIYA",
          start: parseBakuDateTime("2026-10-16", "09:00"),
          end: parseBakuDateTime("2026-10-16", "09:20"),
          patientRestMinutes: 0,
          inPackage: true,
          countsForRest: true,
          quotaKey: "FIZIO",
        },
      ],
      rotationContext: [],
      allocations: [],
    });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.reason).toBe("same_day");
  });

  it("gives a substitute outside every block no block daily cap", () => {
    const loaded = substituteCaps();
    expect(
      dailyCapForQuota(loaded, transferQuotaCode("PARAFFIN", "SVC-UNKNOWN"), "SVC-UNKNOWN"),
    ).toEqual({ quotaKey: "PARAFFIN", dailyCap: 1, dailyUseCap: 1 });
    expect(
      dailyCapForQuota(loaded, "XFER-SVC-LIMFODRENAJ", "SVC-LIMFODRENAJ").quotaKey,
    ).toBe("FIZIO");
  });

  it("does not put a paid extra on a block cap", () => {
    expect(
      quotaForGuestDay(substituteCaps(), {
        inPackage: false,
        procedureCode: "SVC-LIMFODRENAJ",
      }),
    ).toEqual({
      quotaKey: "SVC-LIMFODRENAJ",
      dailyCap: null,
      dailyUseCap: null,
      shareGuestDayCap: false,
    });
  });

  it("reads native blocks from the course snapshot", () => {
    const snapshot = {
      version: 1,
      members: [{ blockCode: "FIZIO", procedureCode: "SVC-LIMFODRENAJ" }],
      procedures: [],
    };
    const fromSnap = membershipsByProcedure({
      entitlementSnapshot: snapshot,
      templateMembers: [{ blockCode: "PARAFFIN", procedureCode: "SVC-LIMFODRENAJ" }],
    });
    expect(fromSnap.get("SVC-LIMFODRENAJ")).toEqual(["FIZIO"]);
    const emptySnap = membershipsByProcedure({
      entitlementSnapshot: { version: 1, members: [], procedures: [] },
      templateMembers: [{ blockCode: "FIZIO", procedureCode: "SVC-LIMFODRENAJ" }],
    });
    expect(emptySnap.size).toBe(0);
    const fromTemplate = membershipsByProcedure({
      entitlementSnapshot: null,
      templateMembers: [{ blockCode: "FIZIO", procedureCode: "SVC-OZONTERAPIYA" }],
    });
    expect(fromTemplate.get("SVC-OZONTERAPIYA")).toEqual(["FIZIO"]);
  });

  it("keeps the predecessor block when the substitute SKU is a member of it", () => {
    const blocks = membershipsByProcedure({
      entitlementSnapshot: {
        version: 1,
        members: [
          { blockCode: "FIZIO", procedureCode: "SVC-LIMFODRENAJ" },
          { blockCode: "PARAFFIN", procedureCode: "SVC-LIMFODRENAJ" },
        ],
        procedures: [],
      },
      templateMembers: [{ blockCode: "MASAJ", procedureCode: "SVC-LIMFODRENAJ" }],
    });
    expect(blocks.get("SVC-LIMFODRENAJ")).toEqual(["FIZIO", "PARAFFIN"]);
    const loaded: EpisodeDailyCaps = {
      caps: new Map([
        ["FIZIO", 2],
        ["PARAFFIN", 1],
      ]),
      useCaps: new Map([
        ["FIZIO", 4],
        ["PARAFFIN", 1],
      ]),
      blocksByProcedure: blocks,
    };
    expect(
      dailyCapForQuota(loaded, transferQuotaCode("PARAFFIN", "SVC-LIMFODRENAJ"), "SVC-LIMFODRENAJ"),
    ).toEqual({ quotaKey: "PARAFFIN", dailyCap: 1, dailyUseCap: 1 });
  });

  it("bug 609: spends the replaced block when the substitute is not a member of it", () => {
    const blocks = membershipsByProcedure({
      entitlementSnapshot: null,
      templateMembers: [
        { blockCode: "MASAJ", procedureCode: "SVC-OZONTERAPIYA" },
        { blockCode: "FIZIO", procedureCode: "SVC-OZONTERAPIYA" },
      ],
    });
    expect(blocks.get("SVC-OZONTERAPIYA")).toEqual(["FIZIO", "MASAJ"]);
    const loaded: EpisodeDailyCaps = {
      caps: new Map([
        ["FIZIO", 2],
        ["MASAJ", 1],
        ["PARAFFIN", 1],
      ]),
      useCaps: new Map([
        ["FIZIO", null],
        ["MASAJ", null],
        ["PARAFFIN", null],
      ]),
      blocksByProcedure: blocks,
    };
    expect(
      dailyCapForQuota(loaded, transferQuotaCode("PARAFFIN", "SVC-OZONTERAPIYA"), "SVC-OZONTERAPIYA"),
    ).toEqual({ quotaKey: "PARAFFIN", dailyCap: 1, dailyUseCap: null });
  });
});

function substituteCaps(): EpisodeDailyCaps {
  return {
    caps: new Map([
      ["PARAFFIN", 1],
      ["FIZIO", 2],
    ]),
    useCaps: new Map([
      ["PARAFFIN", 1],
      ["FIZIO", 4],
    ]),
    blocksByProcedure: new Map([
      ["SVC-LIMFODRENAJ", ["FIZIO"]],
      ["SVC-OZONTERAPIYA", ["FIZIO"]],
    ]),
  };
}

function substituteOrder(procedureCode: string): ScanOrder {
  return {
    id: procedureCode,
    organizationId: "org",
    procedureCode,
    procedureName: procedureCode,
    bodyPart: null,
    inPackage: true,
    quotaKey: "FIZIO",
    dailyCap: 2,
    durationMin: 20,
    dayEndHour: 17,
    patientRestMinutes: 0,
    resourceGapMinutes: 0,
    afterLunchAllowed: true,
    beforeLunchAllowed: true,
    typeHours: {
      dayStartHour: 8,
      dayEndHour: 17,
      lunchStartHour: 13,
      lunchEndHour: 14,
      closedWeekdays: [0],
      saturdayEndHour: 13,
      shortenedDayStartHour: 9,
      shortenedDayEndHour: 13,
      peakModeEnabled: false,
      peakDayEndHour: 17,
    },
    physicalRole: "LOCATION",
    resources: [{ id: "cabin-1", capacity: 1, role: "LOCATION" }],
    staffMode: "HARD",
    procedureTypeId: "type-1",
  };
}
