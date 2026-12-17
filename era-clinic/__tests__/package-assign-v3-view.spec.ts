import {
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

  it("marks only extra-only cards as the red card and sums unpaid extras", () => {
    expect(paidOnlyCard({ packageSeats: 2, extraSeats: 1 })).toBe(false);
    expect(paidOnlyCard({ packageSeats: 0, extraSeats: 1 })).toBe(true);
    expect(paidOnlyCard({ packageSeats: 0, extraSeats: 0 })).toBe(false);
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
