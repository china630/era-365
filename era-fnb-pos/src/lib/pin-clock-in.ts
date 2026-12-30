import { prisma } from "@/lib/prisma";
import { businessDayBounds, currentBusinessDayKey } from "@/lib/business-day";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { createPinClockEvent } from "@/lib/labor-pin";

/** One CLOCK_IN per roster row per business day; outlet stored on the event (spec 16.2.1). */
export async function ensurePinClockInForStaff(input: {
  organizationId: string;
  staffRosterId: string;
  staffCode: string;
  outletId: string;
}) {
  const profile = await getFnbOrgProfile(input.organizationId);
  const day = currentBusinessDayKey(new Date(), profile.businessDayStart);
  const { start, end } = businessDayBounds(day, profile.businessDayStart);
  const existing = await prisma.pinClockEvent.findFirst({
    where: {
      staffRosterId: input.staffRosterId,
      eventType: "CLOCK_IN",
      clockedAt: { gte: start, lt: end },
    },
    orderBy: { clockedAt: "desc" },
  });
  if (existing) return existing;
  return createPinClockEvent({
    staffCode: input.staffCode,
    staffRosterId: input.staffRosterId,
    outletId: input.outletId,
    eventType: "CLOCK_IN",
  });
}