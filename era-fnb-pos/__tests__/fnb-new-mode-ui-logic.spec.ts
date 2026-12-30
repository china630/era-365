import { FnbApiError } from "@/lib/api/client";
import {
  lineOpNeedsManagerPinFromError,
  lineOpNeedsManagerPinUpfront,
} from "@/lib/new-mode/line-op-manager-pin";
import {
  ticketNothingToPay,
  ticketTotalAznFromTicket,
} from "@/lib/ticket-total-display";

describe("ticketTotalAznFromTicket (İkram/Zayi zero server total)", () => {
  it("keeps server total 0 instead of line-sum fallback", () => {
    expect(ticketTotalAznFromTicket("0", 2)).toBe(0);
    expect(ticketTotalAznFromTicket(0, 2)).toBe(0);
  });

  it("uses fallback when totalAzn is absent", () => {
    expect(ticketTotalAznFromTicket(null, 2)).toBe(2);
    expect(ticketTotalAznFromTicket(undefined, 2.5)).toBe(2.5);
  });

  it("flags nothing-to-pay for close-without-sale", () => {
    expect(ticketNothingToPay(0)).toBe(true);
    expect(ticketNothingToPay(0.01)).toBe(false);
  });
});

describe("line-op manager PIN (VOID requiresManager + FnbApiError body)", () => {
  it("prompts upfront for VOID when reason requires manager", () => {
    expect(lineOpNeedsManagerPinUpfront("VOID", { requiresManager: true })).toBe(true);
    expect(lineOpNeedsManagerPinUpfront("VOID", { requiresManager: false })).toBe(false);
  });

  it("reads MANAGER_PIN_REQUIRED from FnbApiError.body", () => {
    const err = new FnbApiError(401, {
      code: "MANAGER_PIN_REQUIRED",
      error: "Manager PIN required",
    });
    expect(lineOpNeedsManagerPinFromError(err)).toBe(true);
    expect(lineOpNeedsManagerPinFromError({ code: "MANAGER_PIN_REQUIRED" })).toBe(true);
    expect(lineOpNeedsManagerPinFromError(new Error("x"))).toBe(false);
  });
});