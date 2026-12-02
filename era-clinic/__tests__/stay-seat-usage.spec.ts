import {
  atStaySeatCap,
  canAddStaySeats,
  exceedsStaySeatMax,
  maxStayGoalQty,
  remainingStayAdds,
  remainingStayAddsWithDraft,
  staySeatHeadcount,
} from "../src/domain/sanatorium/stay-seat-usage";

describe("staySeatHeadcount (package + extras share stay days)", () => {
  it("sums blue fact, package draft, unpaid and paid extras", () => {
    expect(
      staySeatHeadcount({
        packageFact: 7,
        packageDraft: 0,
        unpaidExtra: 5,
        paidExtra: 0,
      }),
    ).toBe(12);
  });

  it("treats missing parts as 0 and floors", () => {
    expect(staySeatHeadcount({ packageFact: 3.9, unpaidExtra: -1 })).toBe(3);
  });
});

describe("stay seat cap gates", () => {
  it("blocks + when package already fills stayMax (Viorica 7+extras hole)", () => {
    const head = staySeatHeadcount({ packageFact: 7, unpaidExtra: 0 });
    expect(atStaySeatCap(head, 7)).toBe(true);
    expect(canAddStaySeats(head, 1, 7)).toBe(false);
  });

  it("allows extras only while total stays under stayMax", () => {
    const head = staySeatHeadcount({ packageFact: 5, unpaidExtra: 1 });
    expect(canAddStaySeats(head, 1, 7)).toBe(true);
    expect(canAddStaySeats(head, 2, 7)).toBe(false);
  });

  it("exceedsStaySeatMax is strict >", () => {
    expect(exceedsStaySeatMax(7, 7)).toBe(false);
    expect(exceedsStaySeatMax(8, 7)).toBe(true);
  });
});

describe("tail-based stay goal (past seats outside horizon do not burn)", () => {
  it("Aziza: 5 total, 3 in tail, 6 working days → max goal 8; +checkout → 9", () => {
    expect(
      maxStayGoalQty({
        assignedQty: 5,
        seatsInHorizon: 3,
        stayWorkingDays: 6,
      }),
    ).toBe(8);
    expect(
      maxStayGoalQty({
        assignedQty: 5,
        seatsInHorizon: 3,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(9);
  });

  it("remainingStayAdds is free tail buckets (+ optional checkout)", () => {
    expect(
      remainingStayAdds({ seatsInHorizon: 3, stayWorkingDays: 6 }),
    ).toBe(3);
    expect(
      remainingStayAdds({
        seatsInHorizon: 3,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(4);
    expect(
      remainingStayAdds({ seatsInHorizon: 6, stayWorkingDays: 6 }),
    ).toBe(0);
  });

  it("unsaved package/extra draft shares the same free buckets (no double-dip to 12)", () => {
    // Board: 3 marks; package goal +4 and extras +5 claimed without Saxla → 12 total.
    // Only 6 working days in tail → 0 free left (must not allow another +).
    expect(
      remainingStayAddsWithDraft({
        seatsInHorizon: 3,
        unsavedAdds: 4 + 5,
        stayWorkingDays: 6,
      }),
    ).toBe(0);
    // 2 free days left after 3 marks: package draft of 2 fills them; extras get 0.
    expect(
      remainingStayAddsWithDraft({
        seatsInHorizon: 3,
        unsavedAdds: 2,
        stayWorkingDays: 5,
      }),
    ).toBe(0);
    expect(
      remainingStayAddsWithDraft({
        seatsInHorizon: 3,
        unsavedAdds: 0,
        stayWorkingDays: 5,
      }),
    ).toBe(2);
  });
});
