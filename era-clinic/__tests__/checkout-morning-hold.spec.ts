import { isCheckoutMorningHoldMiss } from "@/domain/sanatorium/checkout-morning-hold.pure";

describe("isCheckoutMorningHoldMiss", () => {
  it("treats legacy horizon misses as hold-eligible", () => {
    for (const reason of ["no_slot", "no_day", "same_day", "day_full"] as const) {
      expect(isCheckoutMorningHoldMiss({ reason })).toBe(true);
    }
  });

  it("treats cabin_busy, patient_rest, and staff_busy as hold-eligible", () => {
    expect(isCheckoutMorningHoldMiss({ reason: "cabin_busy" })).toBe(true);
    expect(isCheckoutMorningHoldMiss({ reason: "patient_rest" })).toBe(true);
    expect(isCheckoutMorningHoldMiss({ reason: "staff_busy" })).toBe(true);
  });

  it("never holds attempt-cap or OPEN scheduling misses", () => {
    expect(isCheckoutMorningHoldMiss({ reason: "no_slot", hitAttemptCap: true })).toBe(false);
    expect(isCheckoutMorningHoldMiss({ reason: "cabin_busy", hitAttemptCap: true })).toBe(false);
    expect(
      isCheckoutMorningHoldMiss({ reason: "patient_rest", schedulingMode: "OPEN" }),
    ).toBe(false);
  });
});