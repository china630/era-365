import { PROCEDURE_ENTITLEMENT_STATUSES } from "@/domain/sanatorium/entitlement-usage.service";
import {
  PACKAGE_QUOTA_BURN_STATUSES,
  foldPackageQuotaBurn,
  lanePlusStep,
  packageQuotaRemaining,
  planPackageAdd,
  recoverQuotaRemainingDraft,
  resolveSkuPackageQuota,
  takeWithinQuota,
} from "@/domain/sanatorium/package-quota-remaining";
import {
  formatQuotaRemainingError,
  readQuotaRemainingLines,
} from "@/lib/quota-remaining-message";

describe("package quota remaining — snapshot and extras share one burn list", () => {
  it("does not burn unplaced PROPOSED (same_day hold included)", () => {
    expect([...PACKAGE_QUOTA_BURN_STATUSES]).toEqual([...PROCEDURE_ENTITLEMENT_STATUSES]);
    const row = { circ: 0, consumed: 0 };
    foldPackageQuotaBurn("PROPOSED", row);
    foldPackageQuotaBurn("SCHEDULED", row);
    foldPackageQuotaBurn("SCHEDULED", row);
    foldPackageQuotaBurn("SCHEDULED", row);
    foldPackageQuotaBurn("SCHEDULED", row);
    foldPackageQuotaBurn("COMPLETED", row);
    expect(row).toEqual({ circ: 4, consumed: 1 });
    expect(packageQuotaRemaining(11, row.circ + row.consumed)).toBe(6);
  });

  it("resolves a shared block that is hidden from the procedure menu", () => {
    expect(
      resolveSkuPackageQuota({
        code: "SOLLYUKS",
        balances: [
          { procedureCode: "SOLLYUKS", remaining: 0 },
          { procedureCode: "PHYSIO_POOL", remaining: 4, isPool: true },
        ],
        membersByBlock: { PHYSIO_POOL: ["AMPLIPULS", "SOLLYUKS"] },
      }),
    ).toEqual({ rem: 4, burnPool: "PHYSIO_POOL" });
  });

  it("returns 0 when the hidden block is exhausted too", () => {
    expect(
      resolveSkuPackageQuota({
        code: "SOLLYUKS",
        balances: [{ procedureCode: "PHYSIO_POOL", remaining: 0, isPool: true }],
        membersByBlock: { PHYSIO_POOL: ["SOLLYUKS"] },
      }),
    ).toEqual({ rem: 0, burnPool: null });
  });
});

describe("package add does not silently push overflow to paid", () => {
  it("caps the package at remaining and reports the paid overflow", () => {
    expect(
      planPackageAdd({ requestedQty: 5, packageRemaining: 1, stayFree: 10 }),
    ).toEqual({ inPackageQty: 1, paidOverflow: 4 });
  });

  it("stays on the package while unplaced sessions left remaining", () => {
    expect(lanePlusStep({ goal: 9, fact: 9, packageRemaining: 2 })).toBe("package");
    expect(lanePlusStep({ goal: 11, fact: 9, packageRemaining: 2 })).toBe("paid");
  });

  it("moves a rejected paid draft back onto the package up to remaining", () => {
    const recovered = recoverQuotaRemainingDraft({
      extraDraft: [
        { procedureCode: "SOLLYUKS", qty: 4 },
        { procedureCode: "OTHER", qty: 1 },
      ],
      failures: [{ procedureCode: "SOLLYUKS", remaining: 2 }],
    });
    expect(recovered.extras).toEqual([{ procedureCode: "OTHER", qty: 1 }]);
    expect(recovered.packageMoves).toEqual([{ procedureCode: "SOLLYUKS", qty: 2 }]);
  });

  it("drops every paid row when the 409 has no structured lines", () => {
    expect(
      recoverQuotaRemainingDraft({
        extraDraft: [{ procedureCode: "SOLLYUKS", qty: 4 }],
        failures: [],
      }),
    ).toEqual({ extras: [], packageMoves: [] });
  });
});

describe("checkout morning does not seat past reused quota", () => {
  it("keeps only the rows that still fit", () => {
    const split = takeWithinQuota(["a", "b", "c"], 1);
    expect(split.keep).toEqual(["a"]);
    expect(split.drop).toEqual(["b", "c"]);
  });
});

describe("QUOTA_REMAINING message", () => {
  const t = (key: string, values?: Record<string, string | number>) =>
    `${key}:${values?.name}:${values?.remaining}`;

  it("reads procedure name and remaining from the 409 body", () => {
    const body = {
      code: "QUOTA_REMAINING",
      procedureCode: "SOLLYUKS",
      procedureName: "Sollyuks",
      quotaCode: "PHYSIO_POOL",
      remaining: 2,
      quotaTotal: 11,
    };
    expect(readQuotaRemainingLines(body)[0]).toMatchObject({
      procedureName: "Sollyuks",
      remaining: 2,
      quotaTotal: 11,
    });
    expect(formatQuotaRemainingError(body, t)).toBe("packageAssignQuotaRemaining:Sollyuks:2");
  });
});
