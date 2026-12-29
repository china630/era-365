import { parseBakuDateTime } from "@/lib/baku-day";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    procedureType: { findFirst: jest.fn() },
    procedureOrder: { count: jest.fn() },
  },
}));

jest.mock("@/domain/settings/scheduling-settings", () => ({
  getSchedulingSettings: jest.fn().mockResolvedValue({ schedulingSlotMinutes: 5 }),
  getTenantWorkHours: jest.fn().mockResolvedValue({ dayStartHour: 10 }),
}));

jest.mock("@/lib/baku-day", () => {
  const actual = jest.requireActual<typeof import("@/lib/baku-day")>("@/lib/baku-day");
  return {
    ...actual,
    todayBakuYmd: () => "2026-12-29",
  };
});

import { prisma } from "@/lib/prisma";
import { remainingCheckoutMorningSlotQty } from "@/domain/sanatorium/checkout-morning-stay-cap";
import { checkoutMorningGrossSlotMax } from "@/domain/sanatorium/checkout-morning-stay-cap.pure";
import { getTenantWorkHours } from "@/domain/settings/scheduling-settings";

const mocked = prisma as unknown as {
  procedureType: { findFirst: jest.Mock };
  procedureOrder: { count: jest.Mock };
};

describe("remainingCheckoutMorningSlotQty vs checkoutMorningGrossSlotMax", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mocked.procedureOrder.count.mockResolvedValue(0);
    (getTenantWorkHours as jest.Mock).mockResolvedValue({ dayStartHour: 10 });
  });

  it("60-min procedure: server remaining equals UI gross cap (tenant dayStartHour)", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(parseBakuDateTime("2026-12-29", "09:00"));
    mocked.procedureType.findFirst.mockResolvedValue({ durationMin: 60 });
    const endsOn = parseBakuDateTime("2026-12-29", "12:00");
    const serverRem = await remainingCheckoutMorningSlotQty(
      "ep-1",
      "SVC-LONG",
      endsOn,
      [],
    );
    const uiCap = {
      active: true,
      pastCutoff: false,
      finishByMs: parseBakuDateTime("2026-12-29", "12:00").getTime(),
      dayStartHour: 10,
      slotMinutes: 5,
    };
    expect(serverRem).toBe(checkoutMorningGrossSlotMax(uiCap, 60));
    expect(serverRem).toBe(2);
    jest.useRealTimers();
  });
});