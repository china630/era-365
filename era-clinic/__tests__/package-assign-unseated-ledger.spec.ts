jest.mock("@era/satellite-kit/ui", () => ({
  showApiError: jest.fn(),
  showSuccess: jest.fn(),
}));

import {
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