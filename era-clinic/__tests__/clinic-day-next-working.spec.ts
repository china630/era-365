import {
  defaultSaxlaDialogStart,
  nextWorkingYmd,
  notBeforeYmdFromStart,
  saxlaFirstClock,
  saxlaRepeatClock,
  type ClinicDay,
} from "@/domain/planning/clinic-day";
import { bakuDateKey, bakuHourMinute, parseBakuDateTime } from "@/lib/baku-day";

function day(ymd: string, working: boolean): ClinicDay {
  return {
    ymd,
    working,
    kind: working ? "working" : "closed",
    startHour: working ? 9 : 0,
    endHour: working ? 17 : 0,
    overridden: false,
  };
}

describe("nextWorkingYmd", () => {
  const week = [
    day("2026-10-17", true),
    day("2026-10-18", false),
    day("2026-10-19", true),
  ];

  it("leaves an already working day", () => {
    expect(nextWorkingYmd(week, "2026-10-17")).toBe("2026-10-17");
  });

  it("moves Sunday to Monday", () => {
    expect(nextWorkingYmd(week, "2026-10-18")).toBe("2026-10-19");
  });

  it("returns null when the stay has no later working day", () => {
    expect(nextWorkingYmd([day("2026-10-18", false)], "2026-10-18")).toBeNull();
  });
});

describe("notBeforeYmdFromStart", () => {
  it("uses today when Saxla has no start clock", () => {
    expect(notBeforeYmdFromStart(null, "2026-10-19")).toBe("2026-10-19");
  });

  it("uses the Saxla start day when it is today or later", () => {
    expect(notBeforeYmdFromStart(parseBakuDateTime("2026-10-19", "10:00"), "2026-10-19")).toBe(
      "2026-10-19",
    );
    expect(notBeforeYmdFromStart(parseBakuDateTime("2026-10-20", "09:00"), "2026-10-19")).toBe(
      "2026-10-20",
    );
  });

  it("allows yesterday and snaps older days back to today", () => {
    expect(notBeforeYmdFromStart(parseBakuDateTime("2026-10-18", "10:00"), "2026-10-19")).toBe(
      "2026-10-18",
    );
    expect(notBeforeYmdFromStart(parseBakuDateTime("2026-10-17", "10:00"), "2026-10-19")).toBe(
      "2026-10-19",
    );
  });
});

describe("defaultSaxlaDialogStart", () => {
  it("floors to the current hour at 14:35", () => {
    const point = defaultSaxlaDialogStart({
      now: parseBakuDateTime("2026-11-02", "14:35"),
      dayStartHour: 9,
      dayEndHour: 17,
    });
    expect(point).toEqual({ ymd: "2026-11-02", hour: 14 });
  });

  it("uses clinic open before opening and next day after close", () => {
    expect(
      defaultSaxlaDialogStart({
        now: parseBakuDateTime("2026-11-02", "08:20"),
        dayStartHour: 9,
        dayEndHour: 17,
      }),
    ).toEqual({ ymd: "2026-11-02", hour: 9 });
    expect(
      defaultSaxlaDialogStart({
        now: parseBakuDateTime("2026-11-02", "16:40"),
        dayStartHour: 9,
        dayEndHour: 17,
      }),
    ).toEqual({ ymd: "2026-11-02", hour: 16 });
    expect(
      defaultSaxlaDialogStart({
        now: parseBakuDateTime("2026-11-02", "17:05"),
        dayStartHour: 9,
        dayEndHour: 17,
      }),
    ).toEqual({ ymd: "2026-11-03", hour: 9 });
  });
});

describe("saxlaRepeatClock", () => {
  const now = parseBakuDateTime("2026-11-02", "12:26");

  it("stays on the remembered hour while now is earlier", () => {
    const clock = saxlaRepeatClock({ now, rememberedHour: 13, dayStartHour: 9, dayEndHour: 17 });
    expect(bakuDateKey(clock)).toBe("2026-11-02");
    expect(bakuHourMinute(clock).hour).toBe(13);
  });

  it("keeps the remembered hour after it has passed on the same day", () => {
    const later = parseBakuDateTime("2026-11-02", "15:10");
    const clock = saxlaRepeatClock({ now: later, rememberedHour: 13, dayStartHour: 9, dayEndHour: 17 });
    expect(bakuDateKey(clock)).toBe("2026-11-02");
    expect(bakuHourMinute(clock).hour).toBe(13);
  });

  it("does not reopen the morning when nothing was remembered", () => {
    const clock = saxlaRepeatClock({ now, rememberedHour: null, dayStartHour: 9, dayEndHour: 17 });
    expect(bakuHourMinute(clock).hour).toBe(12);
  });

  it("moves remembered hour to the next day after clinic close", () => {
    const evening = parseBakuDateTime("2026-11-02", "18:05");
    const clock = saxlaRepeatClock({
      now: evening,
      rememberedHour: 15,
      dayStartHour: 9,
      dayEndHour: 17,
    });
    expect(bakuDateKey(clock)).toBe("2026-11-03");
    expect(bakuHourMinute(clock).hour).toBe(15);
  });
});

describe("saxlaFirstClock", () => {
  it("keeps the Saxla instant when the first pin is that day", () => {
    const start = parseBakuDateTime("2026-10-19", "11:00");
    expect(saxlaFirstClock(start, "2026-10-19", 9).getTime()).toBe(start.getTime());
  });

  it("moves the Saxla hour onto the first working pin day", () => {
    const clock = saxlaFirstClock(parseBakuDateTime("2026-10-18", "11:00"), "2026-10-19", 9);
    expect(bakuDateKey(clock)).toBe("2026-10-19");
    expect(bakuHourMinute(clock).hour).toBe(11);
  });
});
