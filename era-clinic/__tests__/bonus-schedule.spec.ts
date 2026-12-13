import {
  NAFTA_BONUS_SCHEDULE,
  netFactor,
  normalizeSchedule,
  resolvePerformer,
} from "@/domain/reports/bonus-schedule";

describe("bonus schedule", () => {
  it("keeps 62 percent after 18 and 20", () => {
    expect(netFactor(NAFTA_BONUS_SCHEDULE)).toBeCloseTo(0.62);
  });

  it("splits ambulatory physio into referrer and performer", () => {
    expect(NAFTA_BONUS_SCHEDULE.walkIn.physio).toEqual({ refer: 25, perform: 10 });
    expect(NAFTA_BONUS_SCHEDULE.inHouse.massage).toEqual({ refer: 5, perform: 10 });
    expect(NAFTA_BONUS_SCHEDULE.walkIn.other).toEqual({ refer: 0, perform: 0 });
  });

  it("migrates a saved sheet into blocks without dropping doctors or percents", () => {
    const schedule = normalizeSchedule({
      vatPercent: 18,
      profitTaxPercent: 20,
      fundPercent: 5,
      labPractitionerId: "lab-1",
      usPractitionerId: "us-1",
      coefficients: { "doc-1": 80, "lab-1": 50, "us-1": 70 },
      memberIds: ["doc-1", "lab-1", "us-1"],
      walkIn: { physio: { refer: 11, perform: 9 } },
      inHouse: { massage: { refer: 4, perform: 6 } },
    });
    expect(schedule.walkIn.physio).toEqual({ refer: 11, perform: 9 });
    expect(schedule.inHouse.massage).toEqual({ refer: 4, perform: 6 });
    expect(schedule.inHouse.physio).toEqual(NAFTA_BONUS_SCHEDULE.inHouse.physio);
    expect(schedule.coefficients["doc-1"]).toBe(80);
    const doctors = schedule.blocks.find((block) => block.nameKey === "doctors");
    const lab = schedule.blocks.find((block) => block.performCategory === "lab");
    const diagnostics = schedule.blocks.find((block) => block.performCategory === "func");
    expect(doctors?.memberIds).toEqual(["doc-1"]);
    expect(lab?.memberIds).toEqual(["lab-1"]);
    expect(diagnostics?.memberIds).toEqual(["us-1"]);
    expect(schedule.labPractitionerId).toBe("lab-1");
    expect(schedule.usPractitionerId).toBe("us-1");
    expect(schedule.memberIds).toEqual(["doc-1", "lab-1", "us-1"]);
  });

  it("keeps a renamed custom block and its members on the next read", () => {
    const schedule = normalizeSchedule({
      ...NAFTA_BONUS_SCHEDULE,
      blocks: [
        {
          id: "custom-1",
          name: "Analizlər və diaqnostika",
          nameKey: null,
          performCategory: "lab",
          memberIds: ["lab-9"],
        },
      ],
      coefficients: { "lab-9": 40 },
    });
    expect(schedule.blocks).toHaveLength(1);
    expect(schedule.blocks[0]?.name).toBe("Analizlər və diaqnostika");
    expect(schedule.blocks[0]?.memberIds).toEqual(["lab-9"]);
    expect(schedule.labPractitionerId).toBe("lab-9");
    expect(schedule.coefficients["lab-9"]).toBe(40);
  });

  it("credits the single migrated lab doctor, otherwise the prescriber", () => {
    const schedule = normalizeSchedule({
      labPractitionerId: "lab-1",
      usPractitionerId: null,
      memberIds: ["lab-1", "doc-1"],
    });
    const allowed = new Set(["lab-1", "doc-1"]);
    expect(
      resolvePerformer({
        schedule,
        allowedIds: allowed,
        category: "lab",
        prescriberId: "doc-1",
      }),
    ).toBe("lab-1");
    const open = normalizeSchedule({ memberIds: ["doc-1"] });
    expect(
      resolvePerformer({
        schedule: open,
        allowedIds: new Set(["doc-1"]),
        category: "func",
        prescriberId: "doc-1",
      }),
    ).toBe("doc-1");
    expect(
      resolvePerformer({
        schedule: open,
        allowedIds: new Set(["doc-1"]),
        category: "physio",
        orderPerformerId: "doc-1",
      }),
    ).toBe("doc-1");
  });
});
