import {
  clampSaxlaStartNotInPast,
  defaultSaxlaDialogStart,
  formatSaxlaHm,
  parseSaxlaHm,
  saxlaHalfHourCeil,
  saxlaHalfHourStartOptions,
  saxlaHmFromAudit,
  saxlaRepeatClock,
  saxlaRememberAndSearchClock,
  type SaxlaClinicDay,
} from "@/domain/planning/saxla-start-hm";
import { bakuDateKey, bakuHourMinute, parseBakuDateTime } from "@/lib/baku-day";

function day(ymd: string, working: boolean, startHour = 9, endHour = 17): SaxlaClinicDay {
  return { ymd, working, startHour, endHour };
}

describe("saxlaHalfHourCeil", () => {
  const cases: Array<[string, string]> = [
    ["14:00", "14:30"],
    ["14:10", "14:30"],
    ["14:30", "15:00"],
    ["14:35", "15:00"],
  ];
  it.each(cases)("at %s → %s", (clock, expected) => {
    const hm = saxlaHalfHourCeil(parseBakuDateTime("2026-11-02", clock));
    expect(formatSaxlaHm(hm)).toBe(expected);
  });
});

describe("defaultSaxlaDialogStart", () => {
  it("rounds 14:35 to 15:00 same day", () => {
    expect(
      defaultSaxlaDialogStart({
        now: parseBakuDateTime("2026-11-02", "14:35"),
        dayStartHour: 9,
        dayEndHour: 17,
      }),
    ).toEqual({ ymd: "2026-11-02", hour: 15, minute: 0 });
  });

  it("uses clinic open before opening", () => {
    expect(
      defaultSaxlaDialogStart({
        now: parseBakuDateTime("2026-11-02", "08:20"),
        dayStartHour: 9,
        dayEndHour: 17,
      }),
    ).toEqual({ ymd: "2026-11-02", hour: 9, minute: 0 });
  });

  it("rolls to next working day after close using calendar", () => {
    const days = [
      day("2026-11-02", true),
      day("2026-11-03", false),
      day("2026-11-04", true),
    ];
    expect(
      defaultSaxlaDialogStart({
        now: parseBakuDateTime("2026-11-02", "17:05"),
        dayStartHour: 9,
        dayEndHour: 17,
        days,
      }),
    ).toEqual({ ymd: "2026-11-04", hour: 9, minute: 0 });
  });
});

describe("saxlaRememberAndSearchClock", () => {
  it("keeps chosen hm in audit while search hm is clamped on today", () => {
    const now = parseBakuDateTime("2026-11-02", "15:10");
    const picked = parseBakuDateTime("2026-11-02", "14:00");
    const startAt = clampSaxlaStartNotInPast(picked, now);
    const clocks = saxlaRememberAndSearchClock({
      rawExplicit: picked,
      chosenHm: { hour: 14, minute: 0 },
      priorHm: null,
      startAt,
    });
    expect(clocks.rememberedStartHm).toBe("14:00");
    expect(clocks.searchStartHm).toBe("15:30");
  });
});

describe("clampSaxlaStartNotInPast", () => {
  it("bumps a manual past time on today to the next half hour", () => {
    const now = parseBakuDateTime("2026-11-02", "15:10");
    const picked = parseBakuDateTime("2026-11-02", "14:00");
    const clamped = clampSaxlaStartNotInPast(picked, now);
    expect(formatSaxlaHm(bakuHourMinute(clamped) as { hour: number; minute: number })).toBe("15:30");
  });

  it("keeps future times on today", () => {
    const now = parseBakuDateTime("2026-11-02", "12:00");
    const picked = parseBakuDateTime("2026-11-02", "16:00");
    expect(clampSaxlaStartNotInPast(picked, now).getTime()).toBe(picked.getTime());
  });
});

describe("saxlaRepeatClock", () => {
  it("uses remembered hm while now is earlier", () => {
    const clock = saxlaRepeatClock({
      now: parseBakuDateTime("2026-11-02", "12:26"),
      rememberedHm: { hour: 13, minute: 30 },
      dayStartHour: 9,
      dayEndHour: 17,
    });
    expect(bakuDateKey(clock)).toBe("2026-11-02");
    expect(formatSaxlaHm(bakuHourMinute(clock) as { hour: number; minute: number })).toBe("13:30");
  });

  it("uses half-hour ceil when remembered already passed today", () => {
    const clock = saxlaRepeatClock({
      now: parseBakuDateTime("2026-11-02", "15:10"),
      rememberedHm: { hour: 13, minute: 0 },
      dayStartHour: 9,
      dayEndHour: 17,
    });
    expect(formatSaxlaHm(bakuHourMinute(clock) as { hour: number; minute: number })).toBe("15:30");
  });
});

describe("saxlaHmFromAudit", () => {
  it("prefers startHm over legacy hour", () => {
    expect(saxlaHmFromAudit({ startHm: "14:30", startHour: 9 })).toEqual({ hour: 14, minute: 30 });
    expect(saxlaHmFromAudit({ startHour: 15, startMinute: 30 })).toEqual({ hour: 15, minute: 30 });
  });
});

describe("saxlaHalfHourStartOptions", () => {
  it("includes :00 and :30 inside clinic hours", () => {
    expect(saxlaHalfHourStartOptions(9, 17)).toContain("09:00");
    expect(saxlaHalfHourStartOptions(9, 17)).toContain("09:30");
    expect(saxlaHalfHourStartOptions(9, 17)).not.toContain("17:00");
  });
});

describe("parseSaxlaHm", () => {
  it("rejects non half-hour minutes", () => {
    expect(parseSaxlaHm("14:15")).toBeNull();
    expect(parseSaxlaHm("14:30")).toEqual({ hour: 14, minute: 30 });
  });
});