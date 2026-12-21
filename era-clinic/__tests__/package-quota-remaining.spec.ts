import { PROCEDURE_ENTITLEMENT_STATUSES } from "@/domain/sanatorium/entitlement-usage.service";
import {
  PACKAGE_QUOTA_BURN_STATUSES,
  foldPackageQuotaBurn,
  lanePlusStep,
  packageCardRemainingByLiveSeats,
  packageLineFreeForPaidExtra,
  packageQuotaRemaining,
  packageQuotaStatusSets,
  planPackageAdd,
  quotaBurnedFromRows,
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

  it("spends an open cross-block XFER before the SKU's own balance", () => {
    expect(
      resolveSkuPackageQuota({
        code: "SVC-MASSAGE",
        balances: [
          { procedureCode: "SVC-MASSAGE", remaining: 4 },
          { procedureCode: "XFER-SVC-BATH--SVC-MASSAGE", remaining: 2 },
        ],
        membersByBlock: {},
      }),
    ).toEqual({ rem: 2, burnPool: "XFER-SVC-BATH--SVC-MASSAGE" });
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

describe("packageQuotaStatusSets — one burn list for card, sync, billing, cancelExcess", () => {
  const rows = [
    { status: "SCHEDULED", schedulingMode: "FIXED" },
    { status: "NO_SHOW", schedulingMode: "FIXED" },
    { status: "NO_SHOW", schedulingMode: "OPEN" },
    { status: "SCHEDULED", schedulingMode: "OPEN" },
    { status: "COMPLETED", schedulingMode: "OPEN" },
    { status: "PROPOSED", schedulingMode: "FIXED" },
  ];

  it("counts NO_SHOW when the switch is on (default)", () => {
    expect(packageQuotaStatusSets(true).locked).toEqual(["COMPLETED", "CHECKED_IN", "NO_SHOW"]);
    expect(quotaBurnedFromRows(rows, true)).toBe(4);
    const folded = { circ: 0, consumed: 0 };
    foldPackageQuotaBurn("NO_SHOW", folded);
    expect(folded.consumed).toBe(1);
  });

  it("spares NO_SHOW only when the switch is explicitly false", () => {
    expect(packageQuotaStatusSets(false).fixedBurn).not.toContain("NO_SHOW");
    expect(packageQuotaStatusSets(false).locked).toEqual(["COMPLETED", "CHECKED_IN"]);
    expect(quotaBurnedFromRows(rows, false)).toBe(2);
    const folded = { circ: 0, consumed: 0 };
    foldPackageQuotaBurn("NO_SHOW", folded, { noShowBurnsQuota: false });
    expect(folded).toEqual({ circ: 0, consumed: 0 });
  });
});

describe("package card remaining counts live seats like the Save check (2026-12-15 hotfix)", () => {
  it("OPEN SCHEDULED unmarked holds a seat; CANCELLED does not", () => {
    const rows = [
      { status: "COMPLETED", schedulingMode: "FIXED" },
      { status: "SCHEDULED", schedulingMode: "FIXED" },
      { status: "COMPLETED", schedulingMode: "OPEN" },
      { status: "SCHEDULED", schedulingMode: "OPEN" },
      { status: "CANCELLED", schedulingMode: "OPEN" },
    ];
    const quotaTotal = 5;
    // Snapshot query excludes CANCELLED.
    const live = rows.filter((r) => r.status !== "CANCELLED");
    const fold = { circ: 0, consumed: 0 };
    for (const r of live) foldPackageQuotaBurn(r.status, fold);
    // Old card / billing burn: OPEN SCHEDULED does not burn → 3 burned, remaining 2.
    const burnRemaining = packageQuotaRemaining(quotaTotal, quotaBurnedFromRows(live, true));
    expect(burnRemaining).toBe(2);
    const cardRemaining = packageCardRemainingByLiveSeats({
      burnRemaining,
      quotaTotal,
      inCirculation: fold.circ,
      consumed: fold.consumed,
    });
    // Save check: quotaTotal - (inCirculation + consumed).
    const saveRemaining = Math.min(
      burnRemaining,
      Math.max(0, quotaTotal - (fold.circ + fold.consumed)),
    );
    expect(cardRemaining).toBe(saveRemaining);
    expect(cardRemaining).toBe(1);
    expect(
      packageLineFreeForPaidExtra({
        quotaTotal,
        burned: quotaBurnedFromRows(live, true),
        inCirculation: fold.circ,
        consumed: fold.consumed,
        liveSeats: true,
      }),
    ).toBe(1);
  });

  it("case 1004: 10 unmarked OPEN SCHEDULED rows → card remaining 0", () => {
    const rows = [
      ...Array.from({ length: 54 }, () => ({ status: "COMPLETED", schedulingMode: "FIXED" })),
      ...Array.from({ length: 10 }, () => ({ status: "SCHEDULED", schedulingMode: "OPEN" })),
    ];
    const fold = { circ: 0, consumed: 0 };
    for (const r of rows) foldPackageQuotaBurn(r.status, fold);
    const burnRemaining = packageQuotaRemaining(64, quotaBurnedFromRows(rows, true));
    expect(burnRemaining).toBe(10);
    expect(
      packageCardRemainingByLiveSeats({
        burnRemaining,
        quotaTotal: 64,
        inCirculation: fold.circ,
        consumed: fold.consumed,
      }),
    ).toBe(0);
  });
});
