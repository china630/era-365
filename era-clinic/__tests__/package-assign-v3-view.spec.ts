import {
  assignCardState,
  assignMinusKind,
  assignPlusKind,
  SEAT_DOT_HOVER_MS,
  canMoveSeatSlot,
  extraPriceLine,
  seatDetailReadOnly,
  seatFact,
  dayColumnTone,
  extraDepartmentGroups,
  paidOnlyCard,
  unpaidAmountDue,
} from "@/domain/sanatorium/package-assign-v3-view";

describe("package assign v3 view", () => {
  it("tints past days rose and sunday or checkout as closed", () => {
    expect(
      dayColumnTone({
        ymd: "2026-12-10",
        todayYmd: "2026-12-12",
        checkoutYmd: "2026-12-21",
        closed: false,
        sunday: false,
      }),
    ).toBe("past");
    expect(
      dayColumnTone({
        ymd: "2026-12-13",
        todayYmd: "2026-12-12",
        checkoutYmd: "2026-12-21",
        closed: false,
        sunday: true,
      }),
    ).toBe("closed");
    expect(
      dayColumnTone({
        ymd: "2026-12-21",
        todayYmd: "2026-12-12",
        checkoutYmd: "2026-12-21",
        closed: false,
        sunday: false,
      }),
    ).toBe("closed");
    expect(
      dayColumnTone({
        ymd: "2026-12-14",
        todayYmd: "2026-12-12",
        checkoutYmd: "2026-12-21",
        closed: false,
        sunday: false,
      }),
    ).toBe("open");
  });

  it("groups extra procedures by department and labels a blank department", () => {
    const groups = extraDepartmentGroups(
      [
        { code: "B", name: "Beta", departmentName: "Bath" },
        { code: "A", name: "Alpha", departmentName: "Bath" },
        { code: "Z", name: "Zeta", departmentName: "  " },
      ],
      "Other",
    );
    expect(groups.map((group) => group.department)).toEqual(["Bath", "Other"]);
    expect(groups[0]?.rows.map((row) => row.code)).toEqual(["A", "B"]);
    expect(groups[1]?.rows.map((row) => row.code)).toEqual(["Z"]);
  });

  it("marks package, paid, and mixed cards and sums unpaid extras", () => {
    expect(assignCardState({ packageSeats: 8, extraSeats: 0 })).toBe("package");
    expect(assignCardState({ packageSeats: 0, extraSeats: 2 })).toBe("paid");
    expect(assignCardState({ packageSeats: 8, extraSeats: 1 })).toBe("mixed");
    expect(assignCardState({ packageSeats: 0, extraSeats: 0 })).toBeNull();
    expect(paidOnlyCard({ packageSeats: 2, extraSeats: 1 })).toBe(false);
    expect(paidOnlyCard({ packageSeats: 0, extraSeats: 1 })).toBe(true);
    expect(assignPlusKind({ state: "package", packageRoom: 1 })).toBe("package");
    expect(assignPlusKind({ state: "package", packageRoom: 0 })).toBe("paid");
    expect(assignPlusKind({ state: "mixed", packageRoom: 0 })).toBe("paid");
    expect(assignPlusKind({ state: "paid", packageRoom: 0 })).toBe("paid");
    expect(
      assignMinusKind({ state: "mixed", canMinusPaid: true, canMinusPackage: true }),
    ).toBe("paid");
    expect(
      assignMinusKind({ state: "mixed", canMinusPaid: false, canMinusPackage: true }),
    ).toBe("package");
    expect(assignMinusKind({ state: "package", canMinusPaid: false, canMinusPackage: false })).toBeNull();
    expect(extraPriceLine({ unitPrice: 35, count: 2 })).toBe("35.00 × 2 = 70.00 AZN");
    expect(extraPriceLine({ unitPrice: 18, count: 2 })).toBe("18.00 × 2 = 36.00 AZN");
    expect(extraPriceLine({ unitPrice: null, count: 2 })).toBeNull();
    expect(extraPriceLine({ unitPrice: 10, count: 0 })).toBeNull();
    expect(SEAT_DOT_HOVER_MS).toBeGreaterThanOrEqual(350);
    expect(SEAT_DOT_HOVER_MS).toBeLessThanOrEqual(400);
    const past = seatFact({ ymd: "2026-12-01", todayYmd: "2026-12-17", started: false });
    const started = seatFact({ ymd: "2026-12-17", todayYmd: "2026-12-17", started: true });
    const done = seatFact({ ymd: "2026-12-01", todayYmd: "2026-12-17", started: true });
    const planned = seatFact({ ymd: "2026-12-20", todayYmd: "2026-12-17", started: false });
    expect(past).toBe("missed");
    expect(started).toBe("started");
    expect(done).toBe("done");
    expect(planned).toBe("planned");
    expect(seatDetailReadOnly(past)).toBe(true);
    expect(seatDetailReadOnly(started)).toBe(true);
    expect(seatDetailReadOnly(done)).toBe(true);
    expect(seatDetailReadOnly(planned)).toBe(false);
    expect(canMoveSeatSlot({ isPlatformSuperAdmin: false, canOverride: false, isFoManager: false })).toBe(false);
    expect(canMoveSeatSlot({ isPlatformSuperAdmin: true, canOverride: false, isFoManager: false })).toBe(true);
    expect(canMoveSeatSlot({ isPlatformSuperAdmin: false, canOverride: true, isFoManager: false })).toBe(true);
    expect(canMoveSeatSlot({ isPlatformSuperAdmin: false, canOverride: false, isFoManager: true })).toBe(true);
    const due = unpaidAmountDue(
      [
        { procedureCode: "A", inPackage: true, paid: false },
        { procedureCode: "A", inPackage: false, paid: false },
        { procedureCode: "A", inPackage: false, paid: true },
        { procedureCode: "B", inPackage: false, paid: false },
      ],
      (code) => (code === "A" ? 10 : code === "B" ? 2.5 : null),
    );
    expect(due).toBe(12.5);
  });
});
