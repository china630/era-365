import type { StaffSessionServiceKey } from "@era/contracts";
import type { ExpressCookieResponse } from "./express-cookie-response";
import { clearSatelliteStaffSessionCookiesWithLegacy } from "./satellite-staff-express-cookies";
import { prismaStaffUserSubOrControlPlane } from "./prisma-staff-sub-where";

type UserDb = {
  user: {
    updateMany(args: {
      where: { AND: Array<Record<string, unknown>> };
      data: { sessionVersion: { increment: number } };
    }): Promise<unknown>;
  };
};

/** Clear httpOnly staff cookies (unified + legacy) and bump local sessionVersion when sub known. */
export async function finishSatelliteStaffLogout(input: {
  res: ExpressCookieResponse;
  service: StaffSessionServiceKey;
  prisma?: unknown;
  sessionSub?: string | null;
}): Promise<void> {
  clearSatelliteStaffSessionCookiesWithLegacy(input.res, input.service);
  const sub = input.sessionSub?.trim();
  if (sub && input.prisma) {
    const db = input.prisma as UserDb;
    await db.user.updateMany({
      where: { AND: [prismaStaffUserSubOrControlPlane(sub)] },
      data: { sessionVersion: { increment: 1 } },
    });
  }
}