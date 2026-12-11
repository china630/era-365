import { peekSatelliteRequestOrganizationId } from "@era/satellite-kit";

/**
 * HotelProfile.timezone when this request already carries an organization.
 * No org (login, startup, build) or a failed read → null, and i18n stays on Asia/Baku.
 * Does not open a database connection unless the tenant is already on the request.
 */
export async function resolveHotelIntlTimeZone(): Promise<string | null> {
  const organizationId = peekSatelliteRequestOrganizationId();
  if (!organizationId) return null;
  try {
    const { prisma } = await import("@/lib/prisma");
    const profile = await prisma.hotelProfile.findFirst({
      where: { organizationId },
      orderBy: { createdAt: "asc" },
      select: { timezone: true },
    });
    const timezone = profile?.timezone?.trim();
    return timezone || null;
  } catch {
    return null;
  }
}
