/** Business-day "yesterday" preset (Baku clock, configurable day start). */
import { calendarDayBeforeYmd } from "@/lib/checks-period.pure";
import { currentBusinessDayKey } from "@/lib/business-day";
import { resolveDashboardRange } from "@/lib/dashboard-period.service";

jest.mock("@/lib/fnb-org-profile", () => ({
  getFnbOrgProfile: jest.fn(),
}));

import { getFnbOrgProfile } from "@/lib/fnb-org-profile";

const mockProfile = jest.mocked(getFnbOrgProfile);

async function yesterdayKeyAt(isoUtc: string, businessDayStart: string) {
  mockProfile.mockResolvedValue({ businessDayStart } as Awaited<ReturnType<typeof getFnbOrgProfile>>);
  jest.useFakeTimers({ now: new Date(isoUtc) });
  try {
    const today = currentBusinessDayKey(new Date(isoUtc), businessDayStart);
    const range = await resolveDashboardRange("yesterday");
    expect(range.fromYmd).toBe(range.toYmd);
    expect(range.toYmd).toBe(calendarDayBeforeYmd(today));
    return { today, range };
  } finally {
    jest.useRealTimers();
  }
}

describe("resolveDashboardRange(yesterday)", () => {
  it("uses prior calendar day when now is 14:00 Baku (05:00 start)", async () => {
    const { today, range } = await yesterdayKeyAt("2026-06-15T10:00:00.000Z", "05:00");
    expect(today).toBe("2026-06-15");
    expect(range.toYmd).toBe("2026-06-14");
  });

  it("uses prior calendar day when now is 14:00 Baku (06:00 start)", async () => {
    const { today, range } = await yesterdayKeyAt("2026-06-15T10:00:00.000Z", "06:00");
    expect(today).toBe("2026-06-15");
    expect(range.toYmd).toBe("2026-06-14");
  });

  it("when now is 02:30 Baku before day start, today is previous calendar day (05:00)", async () => {
    const { today, range } = await yesterdayKeyAt("2026-06-13T22:30:00.000Z", "05:00");
    expect(today).toBe("2026-06-14");
    expect(range.toYmd).toBe("2026-06-13");
  });

  it("when now is 02:30 Baku before day start, today is previous calendar day (06:00)", async () => {
    const { today, range } = await yesterdayKeyAt("2026-06-13T22:30:00.000Z", "06:00");
    expect(today).toBe("2026-06-14");
    expect(range.toYmd).toBe("2026-06-13");
  });
});