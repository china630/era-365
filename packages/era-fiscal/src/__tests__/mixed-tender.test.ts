import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { expandSalesForMixedTenderMode } from "../mixed-tender";

describe("mixed tender expansion", () => {
  it("splits PER_TENDER into one sale per cash-like tender", () => {
    const base = {
      organizationId: "org",
      documentRef: "pending-1",
      lines: [{ name: "Settlement", qty: 1, unitPrice: 30 }],
      tenders: [
        { method: "CASH", amount: 10 },
        { method: "CARD", amount: 20 },
      ],
    };
    const expanded = expandSalesForMixedTenderMode(base, "PER_TENDER");
    assert.equal(expanded.length, 2);
    assert.equal(expanded[0]?.documentRef, "pending-1:cash:0");
    assert.equal(expanded[1]?.documentRef, "pending-1:card:1");
  });

  it("keeps SINGLE as one sale", () => {
    const base = {
      organizationId: "org",
      documentRef: "pending-1",
      lines: [{ name: "Settlement", qty: 1, unitPrice: 30 }],
      tenders: [
        { method: "CASH", amount: 10 },
        { method: "CARD", amount: 20 },
      ],
    };
    assert.equal(expandSalesForMixedTenderMode(base, "SINGLE").length, 1);
  });
});