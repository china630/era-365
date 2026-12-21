import { describe, expect, it } from "vitest";
import { allowCombo, changeFromCash, comboKey } from "./pay";

describe("desktop tenders", () => {
  it("keeps two card rows and change only from cash", () => {
    const lines = [
      { method: "CASH", amount: 30, cashTendered: 40 },
      { method: "CARD", amount: 50, cashTendered: 80 },
      { method: "CARD", amount: 20 },
    ];
    expect(changeFromCash(lines)).toBe(10);
    expect(comboKey(lines)).toBe("CASH+CARD");
  });

  it("enforces allowedSplitCombos", () => {
    const lines = [
      { method: "CASH", amount: 10 },
      { method: "CARD", amount: 10 },
    ];
    expect(allowCombo("CASH+CARD", lines)).toBe(true);
    expect(allowCombo("CASH", lines)).toBe(false);
  });
});
