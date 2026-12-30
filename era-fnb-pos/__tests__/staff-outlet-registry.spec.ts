import { outletIsCpLinked, outletIsFnbOnly } from "@/lib/staff-outlet-registry";

describe("staff-outlet-registry", () => {
  const registry = new Set(["XUDMANI", "DISKO"]);

  it("treats ops code in registry as linked without commercial stamp", () => {
    expect(
      outletIsCpLinked({ code: "XUDMANI", commercialRegistryCode: null }, registry),
    ).toBe(true);
    expect(outletIsFnbOnly({ code: "XUDMANI", commercialRegistryCode: null }, registry)).toBe(
      false,
    );
  });

  it("keeps NAFTANI as F&B-only when not in registry", () => {
    expect(outletIsFnbOnly({ code: "NAFTANI", commercialRegistryCode: null }, registry)).toBe(
      true,
    );
    expect(outletIsCpLinked({ code: "DISKO", commercialRegistryCode: null }, registry)).toBe(true);
    expect(outletIsCpLinked({ code: "NAFTANI", commercialRegistryCode: null }, registry)).toBe(
      false,
    );
  });
});