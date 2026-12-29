import {
  type CheckoutMorningStayCapCtx,
  checkoutMorningGrossSlotMax,
  isCheckoutCivilDay,
  maxCheckoutMorningProcedureAdds,
  resolveCheckoutMorningDurationMin,
  resolveCheckoutMorningFinishAt,
} from "@/domain/sanatorium/checkout-morning-stay-cap.pure";
import { parseBakuDateTime } from "@/lib/baku-day";
import {
  canAddOneStaySeat,
  remainingStayAddsWithDraft,
} from "@/domain/sanatorium/stay-seat-usage";

describe("resolveCheckoutMorningFinishAt", () => {
  it("defaults to noon on checkout civil day", () => {
    const endsOn = new Date("2026-12-29T08:00:00.000Z");
    const finish = resolveCheckoutMorningFinishAt(endsOn, "2026-12-29");
    expect(finish).toEqual(parseBakuDateTime("2026-12-29", "12:00"));
  });

  it("uses earlier endsOn clock when before noon", () => {
    const endsOn = parseBakuDateTime("2026-12-29", "10:30");
    const finish = resolveCheckoutMorningFinishAt(endsOn, "2026-12-29");
    expect(finish).toEqual(parseBakuDateTime("2026-12-29", "10:30"));
  });
});

describe("resolveCheckoutMorningDurationMin", () => {
  it("falls back to 30 only when missing (server parity)", () => {
    expect(resolveCheckoutMorningDurationMin(null)).toBe(30);
    expect(resolveCheckoutMorningDurationMin(undefined)).toBe(30);
    expect(resolveCheckoutMorningDurationMin(60)).toBe(60);
  });
});

describe("checkoutMorningGrossSlotMax (UI board)", () => {
  const finishBy = parseBakuDateTime("2026-12-29", "12:00");
  const now = parseBakuDateTime("2026-12-29", "09:00");
  const cap: CheckoutMorningStayCapCtx = {
    active: true,
    pastCutoff: false,
    finishByMs: finishBy.getTime(),
    dayStartHour: 9,
    slotMinutes: 5,
  };

  it("60-min procedure allows half the slots of 30-min", () => {
    const short = checkoutMorningGrossSlotMax(cap, 30, now);
    const long = checkoutMorningGrossSlotMax(cap, 60, now);
    expect(short).toBe(6);
    expect(long).toBe(3);
  });
});

describe("maxCheckoutMorningProcedureAdds", () => {
  const finishBy = parseBakuDateTime("2026-12-29", "12:00");

  it("allows multiple procedures that fit before noon (30 min slots from 09:00)", () => {
    const now = parseBakuDateTime("2026-12-29", "09:00");
    const adds = maxCheckoutMorningProcedureAdds({
      now,
      finishBy,
      dayStartHour: 9,
      durationMin: 30,
      slotMinutes: 5,
      occupiedOnCheckout: 0,
    });
    expect(adds).toBe(6);
  });

  it("subtracts procedures already on checkout day", () => {
    const now = parseBakuDateTime("2026-12-29", "09:00");
    expect(
      maxCheckoutMorningProcedureAdds({
        now,
        finishBy,
        dayStartHour: 9,
        durationMin: 30,
        slotMinutes: 5,
        occupiedOnCheckout: 2,
      }),
    ).toBe(4);
  });

  it("returns 0 after checkout morning cutoff", () => {
    const now = parseBakuDateTime("2026-12-29", "12:05");
    expect(
      maxCheckoutMorningProcedureAdds({
        now,
        finishBy,
        dayStartHour: 9,
        durationMin: 30,
        slotMinutes: 5,
        occupiedOnCheckout: 0,
      }),
    ).toBe(0);
  });
});

describe("stay-seat-usage checkout civil day", () => {
  it("checkout day with staySeatMax=0 uses slot budget (not soft +1 only)", () => {
    expect(isCheckoutCivilDay("2026-12-29", "2026-12-29")).toBe(true);
    expect(
      remainingStayAddsWithDraft({
        seatsInHorizon: 0,
        unsavedAdds: 0,
        stayWorkingDays: 0,
        checkoutMorningFree: true,
        checkoutMorningSlotMax: 6,
        checkoutDayOccupied: 0,
      }),
    ).toBe(6);
    expect(
      canAddOneStaySeat({
        seatsInHorizon: 0,
        unsavedAdds: 0,
        stayWorkingDays: 0,
        checkoutMorningFree: true,
        checkoutMorningSlotMax: 6,
        checkoutDayOccupied: 5,
      }),
    ).toBe(true);
    expect(
      canAddOneStaySeat({
        seatsInHorizon: 0,
        unsavedAdds: 0,
        stayWorkingDays: 0,
        checkoutMorningFree: true,
        checkoutMorningSlotMax: 6,
        checkoutDayOccupied: 6,
      }),
    ).toBe(false);
  });

  it("non-checkout days keep tail buckets unchanged", () => {
    expect(
      remainingStayAddsWithDraft({
        seatsInHorizon: 3,
        unsavedAdds: 0,
        stayWorkingDays: 6,
        checkoutMorningFree: true,
      }),
    ).toBe(4);
  });
});