import {
  computeServiceAzn,
  outletsAllowCrossTransfer,
  remapSeatNumbers,
} from "@/lib/ticket-outlet-transfer.pure";

describe("ticket-outlet-transfer.pure", () => {
  it("blocks cross propertyCode transfers when both are set", () => {
    expect(
      outletsAllowCrossTransfer(
        { active: true, propertyCode: "A" },
        { active: true, propertyCode: "B" },
      ),
    ).toBe(false);
    expect(
      outletsAllowCrossTransfer(
        { active: true, propertyCode: "A" },
        { active: true, propertyCode: "a" },
      ),
    ).toBe(true);
  });

  it("computes service on subtotal", () => {
    expect(computeServiceAzn(100, 10)).toBe(10);
  });

  it("remaps conflicting seat numbers", () => {
    const map = remapSeatNumbers([2, 2], new Set([2]));
    expect(map.get(2)).toBe(1);
  });
});