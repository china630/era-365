import { parsePosUiMode, readEffectivePosUiMode } from "@/lib/pos-ui-mode";
import { elektraTableTone, elapsedMinutes } from "@/lib/elektra-table-status";

describe("POS UI mode", () => {
  it("defaults unknown values to elektra and keeps classic", () => {
    expect(parsePosUiMode(null)).toBe("elektra");
    expect(parsePosUiMode("")).toBe("elektra");
    expect(parsePosUiMode("elektra")).toBe("elektra");
    expect(parsePosUiMode("classic")).toBe("classic");
  });

  it("uses new mode unless manager enabled classic session", () => {
    expect(readEffectivePosUiMode(false)).toBe("elektra");
    expect(readEffectivePosUiMode(true)).toBe("elektra");
  });
});

describe("Elektra table tone", () => {
  it("maps free, order, precheck, awaiting, and reserved", () => {
    expect(elektraTableTone({ status: "FREE" })).toBe("free");
    expect(elektraTableTone({ status: "OCCUPIED", currentTicketId: "t1" })).toBe("order");
    expect(elektraTableTone({ status: "OCCUPIED", currentTicketId: "t1", precheck: true })).toBe("precheck");
    expect(elektraTableTone({ status: "OCCUPIED", ticketStatus: "HELD" })).toBe("awaiting");
    expect(elektraTableTone({ status: "DIRTY" })).toBe("awaiting");
    expect(elektraTableTone({ status: "RESERVED" })).toBe("reserved");
  });

  it("counts elapsed minutes from the opened timestamp", () => {
    const opened = "2026-12-20T16:00:00.000Z";
    expect(elapsedMinutes(opened, Date.parse("2026-12-20T16:38:00.000Z"))).toBe(38);
  });
});
