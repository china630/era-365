import { countRemainingOpenSeatDays } from "@/domain/sanatorium/stay-seat-cap";
import { parseBakuDateTime } from "@/lib/baku-day";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    clinicalEpisode: { findUnique: jest.fn() },
    procedureOrder: { findMany: jest.fn(), count: jest.fn() },
    procedureType: { findFirst: jest.fn() },
  },
}));

jest.mock("@/domain/planning/clinic-day", () => ({
  listClinicDays: jest.fn(),
}));

jest.mock("@/domain/settings/scheduling-settings", () => ({
  getSchedulingSettings: jest.fn().mockResolvedValue({ schedulingSlotMinutes: 5 }),
  getTenantWorkHours: jest.fn().mockResolvedValue({ dayStartHour: 9 }),
  alignDurationToSlotMinutes: (duration: number, _slot: number) => duration,
}));

jest.mock("@/lib/baku-day", () => {
  const actual = jest.requireActual<typeof import("@/lib/baku-day")>("@/lib/baku-day");
  return {
    ...actual,
    todayBakuYmd: () => "2026-12-29",
  };
});

import { prisma } from "@/lib/prisma";
import { listClinicDays } from "@/domain/planning/clinic-day";

const mocked = prisma as unknown as {
  clinicalEpisode: { findUnique: jest.Mock };
  procedureOrder: { count: jest.Mock };
  procedureType: { findFirst: jest.Mock };
};

describe("countRemainingOpenSeatDays on checkout civil day", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mocked.clinicalEpisode.findUnique.mockResolvedValue({
      plannedEndsOn: parseBakuDateTime("2026-12-29", "12:00"),
      programInstance: { endsOn: parseBakuDateTime("2026-12-29", "12:00") },
    });
    (listClinicDays as jest.Mock).mockResolvedValue([{ ymd: "2026-12-29", working: true }]);
    mocked.procedureType.findFirst.mockResolvedValue({ durationMin: 30 });
    mocked.procedureOrder.count.mockResolvedValue(0);
  });

  it("returns slot fits before noon (not a single day-bucket)", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(parseBakuDateTime("2026-12-29", "09:00"));
    const cap = await countRemainingOpenSeatDays("ep-1", "SVC-PHYSIO", {
      includeCheckoutMorning: true,
    });
    expect(cap.remainingSeatDays).toBeGreaterThan(1);
    expect(cap.horizonEndYmd).toBe("2026-12-29");
    jest.useRealTimers();
  });

  it("after noon on checkout day returns 0", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(parseBakuDateTime("2026-12-29", "12:30"));
    const cap = await countRemainingOpenSeatDays("ep-1", "SVC-PHYSIO", {
      includeCheckoutMorning: true,
    });
    expect(cap.remainingSeatDays).toBe(0);
    jest.useRealTimers();
  });
});