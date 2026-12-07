import {
  packageAssignFailureKind,
  seatLinesFromCreated,
  unplacedPackageLines,
} from "@/domain/sanatorium/package-assign-seat-settle";

describe("package assign seating settle", () => {
  const lines = [
    { procedureCode: "SVC-BATH-4", qty: 2, quotaCode: "BATH_POOL" },
    { procedureCode: "SVC-ULTRA", qty: 2, quotaCode: "SVC-ULTRA" },
    { procedureCode: "SVC-MAGNET", qty: 2, quotaCode: "SVC-MAGNET" },
    { procedureCode: "SVC-IR", qty: 1, quotaCode: "SVC-IR" },
  ];
  const names = new Map([
    ["SVC-BATH-4", "Bath"],
    ["SVC-ULTRA", "Ultraphonophoresis"],
    ["SVC-MAGNET", "Magnetotherapy"],
    ["SVC-IR", "Infrared"],
  ]);

  it("keeps seated lines and lists the ones a later conflict did not write", () => {
    const seats = seatLinesFromCreated(lines, ["b1", "b2", "u1", "u2", "m1", "m2", "i1"], names);
    const scheduled = new Set(["b1", "b2", "u1", "u2"]);
    expect(packageAssignFailureKind(scheduled.size)).toBe("partial");
    expect(
      unplacedPackageLines({
        lines: seats,
        savedIds: scheduled,
        fallbackReason: "PLACE_FAILED",
      }).map((row) => ({ code: row.procedureCode, qty: row.qty, reason: row.reason })),
    ).toEqual([
      { code: "SVC-MAGNET", qty: 2, reason: "PLACE_FAILED" },
      { code: "SVC-IR", qty: 1, reason: "PLACE_FAILED" },
    ]);
  });

  it("is a conflict only when the save persisted no seated row", () => {
    const seats = seatLinesFromCreated(lines, ["b1", "b2"], names);
    expect(packageAssignFailureKind(0)).toBe("conflict");
    expect(
      unplacedPackageLines({
        lines: seats,
        savedIds: new Set(),
        fallbackReason: "PLACE_FAILED",
      }).map((row) => row.procedureCode),
    ).toEqual(["SVC-BATH-4", "SVC-ULTRA", "SVC-MAGNET", "SVC-IR"]);
  });

  it("counts sessions that were never inserted as unplaced", () => {
    const seats = seatLinesFromCreated(
      [{ procedureCode: "SVC-IR", qty: 4, quotaCode: "SVC-IR" }],
      ["i1"],
      names,
    );
    const unplaced = unplacedPackageLines({
      lines: seats,
      savedIds: new Set(["i1"]),
      fallbackReason: "no_slot",
    });
    expect(unplaced).toEqual([
      {
        procedureCode: "SVC-IR",
        procedureName: "Infrared",
        qty: 3,
        reason: "no_slot",
      },
    ]);
  });
});
