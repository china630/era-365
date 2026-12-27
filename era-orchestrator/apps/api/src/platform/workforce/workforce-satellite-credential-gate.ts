import { BadRequestException } from "@nestjs/common";
import { StaffCredentialClass } from "@era365/database";
import {
  isComplexStaffPassword,
  MANAGER_PROMOTION_PASSWORD_MESSAGE,
} from "../../auth/staff-password-policy";
import type { AuthService } from "../../auth/auth.service";
import type { PrismaService } from "../../prisma/prisma.service";
import { normalizeNewSatelliteStaffPin } from "./workforce-staff-login";

export const WORKFORCE_MANAGER_PROMOTION_PASSWORD_REQUIRED =
  "MANAGER_PROMOTION_PASSWORD_REQUIRED" as const;

/** Keep in sync with `@era/satellite-kit` `staffCredentialClassForRoleCode` (jest maps kit barrel to staff-pin only). */
function satelliteRoleCredentialClass(satelliteRole: string): StaffCredentialClass {
  const code = satelliteRole.trim();
  if (!code) return StaffCredentialClass.STAFF;
  if (
    /(?:^|[_-])(ADMIN|MANAGER|DIRECTOR|OWNER|SUPERVISOR|HEAD)(?:$|[_-])/i.test(code) ||
    /_ADMIN$/i.test(code) ||
    /^ADMIN_/i.test(code) ||
    code === "Hotel_Admin" ||
    code === "CLINIC_ADMIN" ||
    code === "Manager"
  ) {
    return StaffCredentialClass.MANAGER;
  }
  return StaffCredentialClass.STAFF;
}

export function normalizeSatelliteStaffCredentialPassword(
  raw: string | undefined | null,
): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  if (isComplexStaffPassword(trimmed)) return trimmed;
  return normalizeNewSatelliteStaffPin(trimmed);
}

/** Reject STAFF→MANAGER satellite role fan-out unless CP already MANAGER or password supplied. */
export async function assertPlatformStaffReadyForSatelliteRole(
  deps: {
    prisma: PrismaService;
    authService: AuthService;
  },
  input: {
    organizationId: string;
    platformUserId: string | null | undefined;
    satelliteRole: string;
    login: string;
    pinOverride?: string | null;
  },
): Promise<void> {
  const userId = input.platformUserId?.trim() ?? "";
  if (!userId) return;

  const nextClass = satelliteRoleCredentialClass(input.satelliteRole);
  if (nextClass !== StaffCredentialClass.MANAGER) return;

  const user = await deps.prisma.user.findUnique({
    where: { id: userId },
    select: { staffCredentialClass: true },
  });
  if (!user || user.staffCredentialClass === StaffCredentialClass.MANAGER) {
    return;
  }

  const plain = input.pinOverride?.trim() ?? "";
  if (!plain) {
    throw new BadRequestException({
      code: WORKFORCE_MANAGER_PROMOTION_PASSWORD_REQUIRED,
      message: MANAGER_PROMOTION_PASSWORD_MESSAGE,
    });
  }
  if (!isComplexStaffPassword(plain)) {
    throw new BadRequestException({
      code: "MANAGER_PASSWORD_WEAK",
      message:
        "Complex password required (minimum 8 characters, not a 4–8 digit PIN)",
    });
  }

  await deps.authService.setStaffPlainPassword({
    userId,
    plainPassword: plain,
    staffCredentialClass: StaffCredentialClass.MANAGER,
  });
}