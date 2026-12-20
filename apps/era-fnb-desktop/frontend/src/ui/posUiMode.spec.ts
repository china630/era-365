import { describe, expect, it } from "vitest";
import { elektraTableTone, parsePosUiMode } from "./posUiMode";

describe("desktop POS UI mode", () => {
  it("defaults to elektra", () => {
    expect(parsePosUiMode(undefined)).toBe("elektra");
    expect(parsePosUiMode("classic")).toBe("classic");
  });

  it("maps table tones", () => {
    expect(elektraTableTone({ status: "FREE", ticketId: "" })).toBe("free");
    expect(elektraTableTone({ status: "OCCUPIED", ticketId: "t1" })).toBe("order");
    expect(elektraTableTone({ status: "PRECHECK", ticketId: "t1" }, true)).toBe("precheck");
    expect(elektraTableTone({ status: "AWAITING", ticketId: "t1" })).toBe("awaiting");
    expect(elektraTableTone({ status: "RESERVED", ticketId: "" })).toBe("reserved");
  });
});
