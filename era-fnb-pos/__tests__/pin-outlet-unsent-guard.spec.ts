import { unsentKitchenLineCount } from "@/lib/new-mode/unsent-kitchen-lines";

describe("PIN outlet switch unsent guard (shared with leave order)", () => {
  it("counts only non-VOID NEW/empty kitchen lines", () => {
    expect(
      unsentKitchenLineCount([
        { kitchenStatus: "NEW" },
        { kitchenStatus: "FIRED" },
        { kitchenStatus: "VOID" },
        { kitchenStatus: null },
      ]),
    ).toBe(2);
  });

  it("zero unsent skips leave prompt path", () => {
    expect(unsentKitchenLineCount([{ kitchenStatus: "FIRED" }])).toBe(0);
  });
});