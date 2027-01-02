import fs from "fs";
import path from "path";
import {
  charFromKeyboardEvent,
  normalizeLayoutString,
  parseAccessCardPayload,
  shouldTreatBurstAsCard,
} from "@/lib/access-card/parse";

const fixtures = JSON.parse(
  fs.readFileSync(path.join(__dirname, "../testdata/access-card/tracks.json"), "utf8"),
) as Record<string, string>;

describe("F&B access card parser", () => {
  it("parses ISO Track 1 PAN", () => {
    const parsed = parseAccessCardPayload(fixtures.track1);
    expect(parsed).toMatchObject({ ok: true, kind: "msr", canonical: "4111111111111111", last4: "1111" });
  });

  it("parses ISO Track 2 PAN", () => {
    const parsed = parseAccessCardPayload(fixtures.track2);
    expect(parsed).toMatchObject({ ok: true, kind: "msr", last4: "1111" });
  });

  it("parses SRP-T5 style truncated Track 2", () => {
    const parsed = parseAccessCardPayload(fixtures.track2NaftaT5);
    expect(parsed).toMatchObject({
      ok: true,
      kind: "msr",
      canonical: "6689006936",
      last4: "6936",
    });
  });

  it("parses Track 3", () => {
    const parsed = parseAccessCardPayload(fixtures.track3);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.canonical.length).toBeGreaterThanOrEqual(8);
  });

  it("parses a truncated Track 2", () => {
    const parsed = parseAccessCardPayload(fixtures.truncatedTrack2);
    expect(parsed).toMatchObject({ ok: true, kind: "msr", canonical: "4111111111111111" });
  });

  it("parses RFID hex and decimal UIDs", () => {
    expect(parseAccessCardPayload(fixtures.rfidHex)).toMatchObject({
      ok: true,
      kind: "rfid",
      canonical: "A1B2C3D4E5",
      last4: "C3D4".slice(-4) === "C3D4" ? "D4E5" : "D4E5",
    });
    expect(parseAccessCardPayload(fixtures.rfidHex)).toMatchObject({ last4: "D4E5" });
    expect(parseAccessCardPayload(fixtures.rfidDec)).toMatchObject({ ok: true, kind: "rfid", last4: "5678" });
  });

  it("treats ordinary search text as manual input", () => {
    expect(parseAccessCardPayload(fixtures.manualSearch)).toEqual({ ok: false, reason: "manual" });
  });

  it("keeps a short numeric PIN burst as PIN when typed in the PIN field", () => {
    expect(shouldTreatBurstAsCard("123456", true)).toBe(false);
    expect(shouldTreatBurstAsCard(fixtures.rfidHex, true)).toBe(true);
    expect(shouldTreatBurstAsCard(fixtures.track2, true)).toBe(true);
  });

  it("reads MSR symbols from physical codes on a Russian layout", () => {
    expect(charFromKeyboardEvent({ code: "Semicolon", key: "ж", shiftKey: false })).toBe(";");
    expect(charFromKeyboardEvent({ code: "Digit5", key: "%", shiftKey: true })).toBe("%");
    expect(charFromKeyboardEvent({ code: "Equal", key: "=", shiftKey: false })).toBe("=");
    expect(charFromKeyboardEvent({ code: "Slash", key: ".", shiftKey: true })).toBe("?");
    expect(charFromKeyboardEvent({ code: "KeyB", key: "и", shiftKey: true })).toBe("B");
  });

  it("normalizes RU/AZ fallback characters when code is missing", () => {
    const ruTrack2 = normalizeLayoutString("ж4111111111111111=2512?");
    expect(parseAccessCardPayload(ruTrack2)).toMatchObject({ ok: true, canonical: "4111111111111111" });
    expect(parseAccessCardPayload(fixtures.track2RuSemicolon)).toMatchObject({
      ok: true,
      canonical: "4111111111111111",
    });
  });
});
