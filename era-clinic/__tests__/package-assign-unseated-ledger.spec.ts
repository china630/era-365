jest.mock("@era/satellite-kit/ui", () => ({
  showApiError: jest.fn(),
  showSuccess: jest.fn(),
}));

import {
  collapseUnseatedLedgerMisses,
  formatUnseatedLedgerLine,
  mergeUnseatedLedgerMisses,
  resolveUnseatedMissProcedureName,
} from "@/lib/package-assign-unseated-ledger";
import { packageAssignMissReasonText } from "@/lib/package-assign-toasts";
import type { AssignToastMiss } from "@/lib/package-assign-toasts";

const t = (key: string, values?: Record<string, string | number>) => {
  if (key === "packageAssignUnplacedSessionCount") return `${values?.count} seans oturmadı`;
  if (key === "packageAssignMissRule") return "rule";
  if (key === "packageAssignDayLine") return `${values?.date} — ${values?.reason}`;
  if (key === "packageAssignUnplacedCourseScope") return "kurs üzrə";
  return key;
};

describe("formatUnseatedLedgerLine", () => {
  it("shows session count for a single unseated unit", () => {
    const miss: AssignToastMiss = {
      procedureCode: "ELEKTRO",
      procedureName: "Elektroterapiya",
      qty: 1,
      days: [{ ymd: "2026-12-26", reason: "series_rhythm" }],
    };
    const line = formatUnseatedLedgerLine(miss, t);
    expect(line).toContain("Elektroterapiya");
    expect(line).toContain("(1 seans oturmadı)");
    expect(line).toContain("26.12.2026");
  });
});

describe("resolveUnseatedMissProcedureName", () => {
  it("prefers catalog map over stored miss label", () => {
    const miss: AssignToastMiss = {
      procedureCode: "ELEKTRO",
      procedureName: "Электротерапия",
    };
    expect(
      resolveUnseatedMissProcedureName(miss, { ELEKTRO: "Elektroterapiya" }),
    ).toBe("Elektroterapiya");
  });
});

describe("collapseUnseatedLedgerMisses", () => {
  it("merges duplicate misses into one line with multiplied qty", () => {
    const miss: AssignToastMiss = {
      procedureCode: "MASSAGE",
      procedureName: "Klasik massaj",
      reason: "no_slot",
      ymd: "2027-01-05",
    };
    const collapsed = collapseUnseatedLedgerMisses([miss, miss, miss, miss, miss]);
    expect(collapsed).toHaveLength(1);
    expect(collapsed[0]?.qty).toBe(5);
    expect(collapsed[0]?.ymd).toBeUndefined();
  });

  it("hides misleading lastYmd on course-wide rollup", () => {
    const line = formatUnseatedLedgerLine(
      {
        procedureCode: "MASSAGE",
        procedureName: "Klasik massaj",
        qty: 5,
        reason: "no_slot",
        ymd: "2027-01-05",
      },
      t,
    );
    expect(line).toContain("5 × Klasik massaj");
    expect(line).toContain("kurs üzrə");
    expect(line).not.toContain("2027-01-05");
  });
});

describe("mergeUnseatedLedgerMisses", () => {
  const bath: AssignToastMiss = {
    procedureCode: "BATH",
    procedureName: "Vanna",
    qty: 1,
    reason: "series_rhythm",
  };
  const physio: AssignToastMiss = {
    procedureCode: "ELEKTRO",
    procedureName: "Elektro",
    qty: 1,
    reason: "no_slot",
  };

  it("keeps untouched bath miss when physio save returns new misses only", () => {
    const merged = mergeUnseatedLedgerMisses([bath], [physio], ["ELEKTRO"]);
    expect(merged).toHaveLength(2);
    expect(merged.find((row) => row.procedureCode === "BATH")).toEqual(bath);
    expect(merged.find((row) => row.procedureCode === "ELEKTRO")).toEqual(physio);
  });

  it("drops a seated procedure from the ledger when latest save has no miss for it", () => {
    const merged = mergeUnseatedLedgerMisses([bath, physio], [], ["ELEKTRO"]);
    expect(merged).toEqual([bath]);
  });
});

describe("packageAssignMissReasonText", () => {
  it("maps rest_before_close to its own copy key", () => {
    const keys: string[] = [];
    packageAssignMissReasonText("rest_before_close", (key) => {
      keys.push(key);
      return key;
    });
    expect(keys).toEqual(["packageAssignMissRestBeforeClose"]);
  });
});