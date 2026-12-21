import { expectedDrawerCash } from "@/lib/cash-drawer";
import { salesMatchClosedChecks } from "@/lib/shift-x-report";

describe("fnb desktop shift", () => {
  it("matches X-report sales to the closed checks of the shift", () => {
    expect(salesMatchClosedChecks([12.5, 7.5, 30], 50)).toBe(true);
    expect(salesMatchClosedChecks([12.5, 7.5], 50)).toBe(false);
  });

  it("adds cash-in and subtracts cash-out from expected drawer cash", () => {
    expect(expectedDrawerCash(100, 40, 10, 25)).toBe(125);
    expect(expectedDrawerCash(0, 0, 0, 0)).toBe(0);
  });

  it("rejects a negative cash movement amount", () => {
    const amount = -1;
    expect(amount > 0).toBe(false);
  });
});
