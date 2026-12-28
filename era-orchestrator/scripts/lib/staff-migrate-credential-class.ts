import type { PrismaClient, StaffCredentialClass } from "@era365/database";
import { staffCredentialClassForRoleCode } from "../../../packages/satellite-kit/src/auth/staff-credential-class.ts";
import { hasStaffSatelliteImportLabel } from "./staff-migrate-import-label.ts";

export async function ensureStaffCredentialClassFromSatelliteRole(
  orch: Pick<PrismaClient, "user" | "userStaffSatelliteImport">,
  input: {
    userId: string;
    satelliteKey: string;
    satelliteUserId: string;
    satelliteRoleCode: string | null | undefined;
    dryRun: boolean;
  },
): Promise<void> {
  if (
    await hasStaffSatelliteImportLabel(orch, {
      userId: input.userId,
      satelliteKey: input.satelliteKey,
      satelliteUserId: input.satelliteUserId,
    })
  ) {
    return;
  }

  const desired: StaffCredentialClass = staffCredentialClassForRoleCode(
    input.satelliteRoleCode,
  );
  const row = await orch.user.findUnique({
    where: { id: input.userId },
    select: { staffCredentialClass: true },
  });
  if (!row) return;
  const current = row.staffCredentialClass;
  if (current === desired) return;
  if (current === "MANAGER" && desired === "STAFF") {
    return;
  }
  if (!input.dryRun) {
    await orch.user.update({
      where: { id: input.userId },
      data: { staffCredentialClass: desired },
    });
  }
}

export function staffCredentialClassForMigrateCreate(
  satelliteRoleCode: string | null | undefined,
): StaffCredentialClass {
  return staffCredentialClassForRoleCode(satelliteRoleCode);
}