import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  prepayOffsetAmountForFolio,
  readyPrepayForFiscalSale,
} from "@/lib/services/folio-prepay-sum";

describe("prepay offset cap", () => {
  it("uses folio charge total not remaining balance (deposit already on folio)", () => {
    const prepay = {
      prepaymentSum: 1000,
      prepaymentParents: ["LONG-1"],
      depositIds: ["d1"],
      pendingDepositIds: [],
      pendingAmount: 0,
    };
    assert.equal(prepayOffsetAmountForFolio(prepay, 1000), 1000);
    assert.equal(prepayOffsetAmountForFolio(prepay, 0), 0);
    const ready = readyPrepayForFiscalSale(prepay, 1000);
    assert.equal(ready.prepaymentSum, 1000);
  });

  it("caps offset at folio charges when deposit exceeds charges", () => {
    const prepay = {
      prepaymentSum: 1500,
      prepaymentParents: ["LONG-1"],
      depositIds: ["d1"],
      pendingDepositIds: [],
      pendingAmount: 0,
    };
    assert.equal(prepayOffsetAmountForFolio(prepay, 1000), 1000);
  });
});