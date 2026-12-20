import { describe, expect, it } from "vitest";
import { charFromKeyboardEvent, parseAccessCardPayload, shouldTreatBurstAsCard } from "./accessCardParse";

describe("desktop access card parser", () => {
  it("parses track 2", () => {
    const parsed = parseAccessCardPayload(";4111111111111111=25121010000000000000?");
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.tail).toBe("1111");
  });

  it("maps RU semicolon key via code", () => {
    expect(charFromKeyboardEvent({ code: "Semicolon", key: "ж", shiftKey: false })).toBe(";");
  });

  it("keeps a short numeric PIN burst as PIN in the PIN field", () => {
    expect(shouldTreatBurstAsCard("123456", true)).toBe(false);
    expect(shouldTreatBurstAsCard("A1B2C3D4E5", true)).toBe(true);
  });
});
