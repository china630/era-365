import {
  hotelDateToYmd,
  nightsFromStayWindow,
  nightsInsideMonth,
} from "@/domain/reports/patients-by-country.service";
import { parseBakuDateTime } from "@era/satellite-kit/time";

describe("nightsInsideMonth", () => {
  it("keeps September nights in September and October nights in October", () => {
    const opened = parseBakuDateTime("2026-09-28", "14:00");
    const closed = parseBakuDateTime("2026-10-03", "11:00");
    expect(nightsInsideMonth(opened, closed, "2026-09")).toBe(3);
    expect(nightsInsideMonth(opened, closed, "2026-10")).toBe(2);
  });
});

describe("hotelDateToYmd", () => {
  it("accepts plain YMD and hotel toISOString payloads in Asia/Baku", () => {
    expect(hotelDateToYmd("2026-09-28")).toBe("2026-09-28");
    // 08:00Z = 12:00 Baku same calendar day (hotel noon convention).
    expect(hotelDateToYmd("2026-09-28T08:00:00.000Z")).toBe("2026-09-28");
    expect(hotelDateToYmd("")).toBeNull();
    expect(hotelDateToYmd("not-a-date")).toBeNull();
  });
});

describe("nightsFromStayWindow", () => {
  it("uses hotel check-in inclusive / check-out exclusive YMD", () => {
    expect(nightsFromStayWindow("2026-09-28", "2026-10-03", "2026-09")).toBe(3);
    expect(nightsFromStayWindow("2026-09-28", "2026-10-03", "2026-10")).toBe(2);
  });

  it("accepts hotel ISO timestamps without throwing", () => {
    expect(
      nightsFromStayWindow(
        "2026-09-28T08:00:00.000Z",
        "2026-10-03T08:00:00.000Z",
        "2026-09",
      ),
    ).toBe(3);
  });

  it("prefers hotel window over a shorter episode span when compared side-by-side", () => {
    const episodeOpened = parseBakuDateTime("2026-09-29", "10:00");
    const episodeClosed = parseBakuDateTime("2026-10-01", "12:00");
    const episodeNights = nightsInsideMonth(episodeOpened, episodeClosed, "2026-09");
    const hotelNights = nightsFromStayWindow("2026-09-28", "2026-10-03", "2026-09");
    expect(hotelNights).toBeGreaterThan(episodeNights);
    expect(hotelNights).toBe(3);
    expect(episodeNights).toBe(2);
  });
});
