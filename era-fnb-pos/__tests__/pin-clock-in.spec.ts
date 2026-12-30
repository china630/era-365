import { prisma } from "@/lib/prisma";
import { ensurePinClockInForStaff } from "@/lib/pin-clock-in";

jest.mock("@/lib/fnb-org-profile", () => ({
  getFnbOrgProfile: jest.fn(async () => ({ businessDayStart: "06:00" })),
}));

jest.mock("@/lib/labor-pin", () => ({
  createPinClockEvent: jest.fn(async (data: unknown) => ({ id: "evt-1", ...(data as object) })),
}));

describe("ensurePinClockInForStaff", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it("keys CLOCK_IN by staffRosterId and stores outletId", async () => {
    const findSpy = jest.spyOn(prisma.pinClockEvent, "findFirst").mockResolvedValue(null as never);
    const { createPinClockEvent } = await import("@/lib/labor-pin");
    await ensurePinClockInForStaff({
      organizationId: "org-a",
      staffRosterId: "rost-99",
      staffCode: "W-1",
      outletId: "out-1",
    });
    expect(findSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          staffRosterId: "rost-99",
          eventType: "CLOCK_IN",
        }),
      }),
    );
    expect(createPinClockEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        staffRosterId: "rost-99",
        staffCode: "W-1",
        outletId: "out-1",
      }),
    );
  });
});