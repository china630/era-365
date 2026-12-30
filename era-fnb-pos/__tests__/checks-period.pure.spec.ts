import {
  deriveListStatus,
  countsAsClosedSale,
  isPeriodRangeValid,
  matchesChecksTab,
} from "@/lib/checks-period.pure";

describe("checks-period.pure", () => {
  it("validates inclusive period up to 93 days", () => {
    expect(isPeriodRangeValid("2026-01-01", "2026-01-01")).toBe(true);
    expect(isPeriodRangeValid("2026-01-01", "2026-04-03")).toBe(true);
    expect(isPeriodRangeValid("2026-01-01", "2026-04-04")).toBe(false);
    expect(isPeriodRangeValid("2026-02-01", "2026-01-01")).toBe(false);
  });

  it("marks merged and moved sources as transferred, not sales", () => {
    const transferred = deriveListStatus({
      status: "CLOSED",
      mergedIntoTicketId: "target",
      movedLinesFromCount: 0,
    });
    expect(transferred).toBe("TRANSFERRED");
    expect(
      countsAsClosedSale({ status: "CLOSED", mergedIntoTicketId: "t", listStatus: transferred }),
    ).toBe(false);
  });

  it("filters tabs", () => {
    const row = {
      status: "CLOSED",
      listStatus: "CLOSED" as const,
      hasDiscount: true,
      hasRefund: false,
    };
    expect(matchesChecksTab("discounted", row)).toBe(true);
    expect(matchesChecksTab("refund", row)).toBe(false);
  });
});