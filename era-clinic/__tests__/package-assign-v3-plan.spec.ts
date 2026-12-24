import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  consecutiveSeriesDays,
  legalMoveTargets,
  planAssignV3,
  v3PlanInputWithRequestStart,
  v3SearchFloorHm,
  replacementContraindicated,
  type V3CatalogRow,
  type V3PlanInput,
  type V3Seat,
} from "@/domain/sanatorium/package-assign-v3-plan";
import { parseBakuDateTime } from "@/lib/baku-day";

const days = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"].map((ymd) => ({
  ymd,
}));

function bath(code: string, name: string): V3CatalogRow {
  return {
    code,
    name,
    blockCode: "BATH",
    blockName: "Ванна",
    blockOrder: 1,
    inPackageMenu: true,
    allowPaidSameDayRepeat: false,
    dayCap: 1,
    seriesId: "NAFTALAN",
    rhythm: { baths: 3, rest: 1 },
    blockedBodyParts: [],
    price: null,
  };
}

function seat(partial: Partial<V3Seat> & Pick<V3Seat, "orderId" | "procedureCode" | "ymd">): V3Seat {
  return {
    procedureName: partial.procedureCode,
    time: "09:00",
    cabin: "c1",
    staff: "s1",
    inPackage: true,
    paid: false,
    started: false,
    blockCode: "BATH",
    seriesId: "NAFTALAN",
    bodyPart: "FULL_BODY",
    ...partial,
  };
}

function board(seats: V3Seat[], catalog: V3CatalogRow[]): V3PlanInput {
  return {
    todayYmd: "2026-12-14",
    version: "v1",
    days: [...days, { ymd: "2026-12-19", checkout: true }],
    seats,
    catalog,
    paidPlacementMode: "AUTO",
    windows: ["09:00", "09:30", "10:00"],
  };
}

describe("package assign v3 plan", () => {
  const nafta = bath("NAFTALAN", "Naftalan");
  const chamber = bath("4-KAMERA-VANNA", "Four chamber");

  it("keeps series rhythm for continue and fresh, and does not place four baths in a row", () => {
    const existing = [
      seat({ orderId: "a", procedureCode: "NAFTALAN", ymd: "2026-12-14" }),
      seat({ orderId: "b", procedureCode: "NAFTALAN", ymd: "2026-12-15" }),
    ];
    for (const holes of ["continue", "fresh"] as const) {
      const plan = planAssignV3(board(existing, [nafta, chamber]), {
        baseVersion: "v1",
        answers: { holes },
        lanes: [{ procedureCode: "4-KAMERA-VANNA", autoTarget: 3, kind: "package" }],
      });
      const series = plan.seats.filter((row) => row.seriesId === "NAFTALAN");
      expect(consecutiveSeriesDays(series, "NAFTALAN")).toBeLessThan(4);
      expect(plan.placed.some((row) => row.ymd === "2026-12-16")).toBe(true);
      expect(plan.placed.some((row) => row.ymd === "2026-12-17")).toBe(false);
      expect(plan.misses.flatMap((miss) => miss.days).some((day) => day.ymd === "2026-12-17" && day.reason === "bath_rest")).toBe(true);
    }
  });

  it("rejects a move, a click, and paid-on-miss-days that would break the rhythm", () => {
    const existing = [
      seat({ orderId: "a", procedureCode: "NAFTALAN", ymd: "2026-12-14" }),
      seat({ orderId: "b", procedureCode: "NAFTALAN", ymd: "2026-12-15" }),
      seat({ orderId: "c", procedureCode: "4-KAMERA-VANNA", ymd: "2026-12-16" }),
      seat({ orderId: "d", procedureCode: "4-KAMERA-VANNA", ymd: "2026-12-18", time: "10:00" }),
    ];
    const moved = planAssignV3(board(existing, [nafta, chamber]), {
      moves: [{ orderId: "d", toYmd: "2026-12-17" }],
    });
    expect(moved.moved).toEqual([]);
    expect(moved.seats.find((row) => row.orderId === "d")?.ymd).toBe("2026-12-18");
    expect(moved.keptOld[0]?.reason).toBe("bath_rest");

    const clicked = planAssignV3(board(existing, [nafta, chamber]), {
      cellAdds: [{ procedureCode: "4-KAMERA-VANNA", ymd: "2026-12-17", confirmedPaid: true }],
    });
    expect(clicked.placed).toEqual([]);
    expect(consecutiveSeriesDays(clicked.seats, "NAFTALAN")).toBeLessThan(4);

    const paid = planAssignV3(
      board(existing, [nafta, chamber]),
      {
        lanes: [{ procedureCode: "4-KAMERA-VANNA", autoTarget: 2, kind: "package" }],
        unplacedPaidAdds: [{ procedureCode: "4-KAMERA-VANNA", ymd: "2026-12-17", confirmed: true }],
      },
    );
    expect(paid.placed.some((row) => row.ymd === "2026-12-17")).toBe(false);
  });

  it("lets the third bath of 2 naftalan + chamber through and rests on the fourth", () => {
    const plan = planAssignV3(
      board(
        [
          seat({ orderId: "a", procedureCode: "NAFTALAN", ymd: "2026-12-14" }),
          seat({ orderId: "b", procedureCode: "NAFTALAN", ymd: "2026-12-15" }),
        ],
        [nafta, chamber],
      ),
      { lanes: [{ procedureCode: "4-KAMERA-VANNA", autoTarget: 1, kind: "package" }] },
    );
    expect(plan.placed.map((row) => row.ymd)).toEqual(["2026-12-16"]);
    const fourth = planAssignV3(board(plan.seats, [nafta, chamber]), {
      lanes: [{ procedureCode: "4-KAMERA-VANNA", autoTarget: 2, kind: "package" }],
    });
    expect(fourth.placed.map((row) => row.ymd)).toEqual(["2026-12-18"]);
    expect(consecutiveSeriesDays(fourth.seats, "NAFTALAN")).toBe(3);
  });

  it("skips a full package day, does not invent a paid seat, and peels unpaid paid seats first", () => {
    const physio: V3CatalogRow = {
      ...bath("PHY", "Physio"),
      blockCode: "PHYSIO",
      blockName: "Физио",
      seriesId: null,
      rhythm: null,
      dayCap: 1,
    };
    const full = planAssignV3(
      {
        ...board(
          [
            seat({
              orderId: "taken",
              procedureCode: "OTHER",
              ymd: "2026-12-14",
              blockCode: "PHYSIO",
              seriesId: null,
            }),
            seat({
              orderId: "taken2",
              procedureCode: "OTHER",
              ymd: "2026-12-15",
              blockCode: "PHYSIO",
              seriesId: null,
            }),
          ],
          [physio, { ...physio, code: "OTHER", name: "Other" }],
        ),
        days: [
          { ymd: "2026-12-14" },
          { ymd: "2026-12-15" },
        ],
      },
      { lanes: [{ procedureCode: "PHY", autoTarget: 1, kind: "package" }] },
    );
    expect(full.placed).toEqual([]);
    expect(full.misses[0]?.days[0]).toMatchObject({ ymd: "2026-12-14", reason: "day_full", used: 1, cap: 1 });
    expect(full.misses[0]?.paidOnly).toBe(true);

    const peeled = planAssignV3(
      board(
        [
          seat({ orderId: "pkg", procedureCode: "PHY", ymd: "2026-12-16", blockCode: "PHYSIO", seriesId: null }),
          seat({
            orderId: "extra",
            procedureCode: "PHY",
            ymd: "2026-12-18",
            inPackage: false,
            blockCode: "PHYSIO",
            seriesId: null,
          }),
          seat({
            orderId: "paid",
            procedureCode: "PHY",
            ymd: "2026-12-17",
            inPackage: false,
            paid: true,
            blockCode: "PHYSIO",
            seriesId: null,
          }),
        ],
        [physio],
      ),
      { lanes: [{ procedureCode: "PHY", autoTarget: 0, kind: "package" }] },
    );
    expect(peeled.cancelled).toEqual(["extra", "pkg"]);
    expect(peeled.seats.map((row) => row.orderId)).toEqual(["paid"]);
  });

  it("checks a replacement on its own zone and never describes a contraindication write", () => {
    const predecessor: V3CatalogRow = {
      ...bath("PARAFIN", "Paraffin"),
      seriesId: null,
      rhythm: null,
      blockedBodyParts: ["FULL_BODY"],
    };
    const replacement: V3CatalogRow = {
      ...bath("NAFTALAN", "Naftalan"),
      seriesId: null,
      rhythm: null,
      blockedBodyParts: [],
    };
    expect(replacementContraindicated(predecessor, "FULL_BODY")).toBe(true);
    expect(replacementContraindicated(replacement, "FULL_BODY")).toBe(false);
    const plan = planAssignV3(board([], [predecessor, replacement]), {
      lanes: [{ procedureCode: "NAFTALAN", autoTarget: 1, kind: "package" }],
    });
    expect(plan.placed).toHaveLength(1);
    const source = readFileSync(
      join(__dirname, "../src/domain/sanatorium/package-assign-v3-plan.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/patientContraindication/);
  });

  it("asks before a paid click while package quota remains and the day is full", () => {
    const physio: V3CatalogRow = {
      ...bath("PHY", "Physio"),
      blockCode: "PHYSIO",
      seriesId: null,
      rhythm: null,
      dayCap: 1,
    };
    const plan = planAssignV3(
      board(
        [seat({ orderId: "taken", procedureCode: "OTHER", ymd: "2026-12-14", blockCode: "PHYSIO", seriesId: null })],
        [physio],
      ),
      { cellAdds: [{ procedureCode: "PHY", ymd: "2026-12-14" }] },
    );
    expect(plan.asks).toEqual([
      expect.objectContaining({ kind: "addAsPaid", procedureCode: "PHY", ymd: "2026-12-14" }),
    ]);
    expect(plan.placed).toEqual([]);
  });

  it("applies remembered hm only on course start day for legal moves", () => {
    const input: V3PlanInput = {
      ...board([seat({ orderId: "a", procedureCode: "NAFTALAN", ymd: "2026-12-14" })], [nafta]),
      searchStartHm: "10:30",
      rememberedStartHm: "10:30",
      courseStartYmd: "2026-12-14",
      windows: ["09:00", "09:30", "10:00", "10:30", "11:00"],
    };
    const onStart = legalMoveTargets(input, "a").filter((slot) => slot.ymd === "2026-12-14");
    const later = legalMoveTargets(input, "a").filter((slot) => slot.ymd === "2026-12-15");
    expect(onStart.every((slot) => slot.time >= "10:30")).toBe(true);
    expect(later.length).toBeGreaterThan(0);
    expect(later.map((slot) => slot.time).sort()[0]).toBe("09:00");
  });

  it("does not place auto lanes before chosen Saxla start day", () => {
    const base = board([], [nafta]);
    const input = v3PlanInputWithRequestStart(
      {
        ...base,
        todayYmd: "2026-12-14",
        windows: ["09:00", "09:30", "10:00", "10:30", "11:00"],
        searchStartHm: "14:30",
        rememberedStartHm: "10:30",
        days: [
          { ymd: "2026-12-14", closed: false },
          { ymd: "2026-12-15", closed: false },
          { ymd: "2026-12-16", closed: false, checkout: true },
        ],
      },
      { startOn: "2026-12-15", startHm: "10:30" },
      parseBakuDateTime("2026-12-14", "14:00"),
    );
    const plan = planAssignV3(input, {
      startOn: "2026-12-15",
      startHm: "10:30",
      lanes: [{ procedureCode: "NAFTALAN", autoTarget: 1, kind: "package" }],
    });
    expect(plan.placed.every((row) => row.ymd >= "2026-12-15")).toBe(true);
    if (plan.placed[0]) expect(plan.placed[0].time >= "10:30").toBe(true);
  });

  it("v3SearchFloorHm uses open on days after course start", () => {
    const shortWindows = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00"];
    const input: V3PlanInput = {
      ...board([], [nafta]),
      todayYmd: "2026-12-24",
      courseStartYmd: "2026-12-24",
      searchStartHm: "13:00",
      rememberedStartHm: "13:00",
      windows: shortWindows,
    };
    expect(v3SearchFloorHm(input, "2026-12-26")).toBe("09:00");
    expect(v3SearchFloorHm(input, "2026-12-24")).toBeUndefined();
  });

  it("v3SearchFloorHm opens later stay days at 09:00 when today search was bumped", () => {
    const input: V3PlanInput = {
      ...board([seat({ orderId: "a", procedureCode: "NAFTALAN", ymd: "2026-12-14" })], [nafta]),
      todayYmd: "2026-12-14",
      courseStartYmd: "2026-12-14",
      searchStartHm: "14:30",
      rememberedStartHm: "10:30",
      windows: ["09:00", "09:30", "10:00", "10:30", "11:00", "14:00", "14:30"],
    };
    const targets = legalMoveTargets(input, "a").filter((slot) => slot.ymd === "2026-12-15");
    expect(targets.length).toBeGreaterThan(0);
    expect(targets.map((slot) => slot.time).sort()[0]).toBe("09:00");
  });

  it("offers no rest-day slot when moving a bath", () => {
    const input = board(
      [
        seat({ orderId: "a", procedureCode: "4-KAMERA-VANNA", ymd: "2026-12-14" }),
        seat({ orderId: "b", procedureCode: "4-KAMERA-VANNA", ymd: "2026-12-15" }),
        seat({ orderId: "c", procedureCode: "4-KAMERA-VANNA", ymd: "2026-12-16" }),
        seat({ orderId: "d", procedureCode: "4-KAMERA-VANNA", ymd: "2026-12-18" }),
      ],
      [bath("4-KAMERA-VANNA", "Chamber")],
    );
    const slots = legalMoveTargets(input, "d");
    expect(slots.some((slot) => slot.ymd === "2026-12-17")).toBe(false);
    expect(slots.some((slot) => slot.ymd === "2026-12-18")).toBe(true);
  });
});
