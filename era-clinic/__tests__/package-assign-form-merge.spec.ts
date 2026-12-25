import {
  assignedMatchesFormLine,
  findAssignedFormMergeTarget,
  packageFormMergedGoal,
} from "@/domain/sanatorium/package-assign-form-merge";

describe("package-assign-form-merge", () => {
  const menuQuota = (row: { procedureCode: string; packageQuotaCode?: string | null }) =>
    row.packageQuotaCode || row.procedureCode;

  it("balance add merges into existing lane when regime matches (Amplipuls / SVC-FIZIO)", () => {
    const assigned = [
      {
        procedureCode: "SVC-AMP",
        packageQuotaCode: "SVC-FIZIO",
        regimeKey: "||",
        siteIds: [],
      },
    ];
    const line = {
      procedureCode: "SVC-AMP",
      burnPoolCode: "SVC-FIZIO",
      fingerprint: "||",
    };
    expect(findAssignedFormMergeTarget(assigned, line, menuQuota)).toBe(assigned[0]);
  });

  it("does not treat balance + as silent increment target without form line (pool pick is separate)", () => {
    const assigned = [
      {
        procedureCode: "SVC-AMP",
        packageQuotaCode: "SVC-FIZIO",
        regimeKey: "||",
      },
    ];
    const otherSku = {
      procedureCode: "SVC-UHF",
      burnPoolCode: "SVC-FIZIO",
      fingerprint: "||",
    };
    expect(findAssignedFormMergeTarget(assigned, otherSku, menuQuota)).toBeUndefined();
  });

  it("merges same concrete SKU into the only assigned lane (Vanna room 903)", () => {
    const assigned = [
      {
        procedureCode: "SVC-VANNA",
        packageQuotaCode: "SVC-VANNA",
        regimeKey: "only-site|TAM|{}",
        siteIds: ["only-site"],
      },
    ];
    const line = {
      procedureCode: "SVC-VANNA",
      burnPoolCode: null,
      fingerprint: "back-site|TAM|{}",
      siteIds: ["back-site"],
    };
    expect(assignedMatchesFormLine(assigned[0], line, "SVC-VANNA")).toBe(false);
    expect(findAssignedFormMergeTarget(assigned, line, menuQuota)).toBe(assigned[0]);
  });

  it("packageFormMergedGoal enforces maxGoal like bumpLanePlus", () => {
    expect(packageFormMergedGoal(3, 1, 4)).toEqual({ ok: true, nextGoal: 4 });
    expect(packageFormMergedGoal(4, 1, 4)).toEqual({ ok: false });
  });

  it("splits lanes when two assigned regimes exist for the same SKU", () => {
    const assigned = [
      { procedureCode: "SVC-X", packageQuotaCode: "SVC-X", regimeKey: "r1" },
      { procedureCode: "SVC-X", packageQuotaCode: "SVC-X", regimeKey: "r2" },
    ];
    const line = { procedureCode: "SVC-X", fingerprint: "r1" };
    expect(findAssignedFormMergeTarget(assigned, line, menuQuota)?.regimeKey).toBe("r1");
  });
});