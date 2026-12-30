import {
  calendarDayBeforeYmd,
  deriveListStatus,
  countsAsClosedSale,
  formatCsvTextCell,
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

  it("marks merged and fully moved sources as transferred, not sales", () => {
    const transferred = deriveListStatus({
      status: "CLOSED",
      mergedIntoTicketId: "target",
      movedLinesFromCount: 0,
      totalAzn: 10,
    });
    expect(transferred).toBe("TRANSFERRED");
    expect(
      countsAsClosedSale({ status: "CLOSED", mergedIntoTicketId: "t", listStatus: transferred }),
    ).toBe(false);

    const voidedMove = deriveListStatus({
      status: "VOID",
      mergedIntoTicketId: null,
      movedLinesFromCount: 2,
      totalAzn: 0,
    });
    expect(voidedMove).toBe("TRANSFERRED");
  });

  it("keeps partial line move on paid CLOSED check as closed sale", () => {
    const partial = deriveListStatus({
      status: "CLOSED",
      mergedIntoTicketId: null,
      movedLinesFromCount: 1,
      totalAzn: 42.5,
    });
    expect(partial).toBe("CLOSED");
    expect(
      countsAsClosedSale({ status: "CLOSED", mergedIntoTicketId: null, listStatus: partial }),
    ).toBe(true);
  });

  it("computes calendar yesterday for business-day presets", () => {
    expect(calendarDayBeforeYmd("2026-03-15")).toBe("2026-03-14");
  });

  it("neutralizes CSV formula injection in text cells", () => {
    expect(formatCsvTextCell("=cmd|'/c calc'!A0")).toMatch(/^'/);
    expect(formatCsvTextCell("-10.00")).toMatch(/^'/);
    expect(formatCsvTextCell("10.00")).toBe("10.00");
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