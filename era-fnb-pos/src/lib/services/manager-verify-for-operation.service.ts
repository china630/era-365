import {
  orchestratorStaffAuthClientFromEnv,
  resolveLinkedStaffUserByCpEmployment,
  verifyRosterPinWithOrchestrator,
} from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import {
  clearStaffPinFailures,
  recordStaffPinFailure,
} from "@/lib/labor-pin";
import { resolveActiveStaffByLogin } from "@/lib/staff-roster-login";
import { resolveStaffPermissionsForRoster } from "@/lib/staff-roster-permissions";
import { hasStaffOutletAccess } from "@/lib/staff-outlet-access.service";
import {
  permissionForManagerOperation,
  type ManagerOperationType,
} from "@/lib/manager-operation-types";
import { ManagerPinError } from "@/lib/services/ticket-payment-route-error";

const PIN_FAIL_LIMIT = 5;
const PIN_LOCK_MS = 5 * 60 * 1000;

export type VerifiedManagerForOperation = {
  staffRosterId: string;
  staffCode: string;
  fullName: string;
  login: string;
};

function isPinLocked(row: { pinLockedUntil: Date | null }): boolean {
  return Boolean(row.pinLockedUntil && row.pinLockedUntil.getTime() > Date.now());
}

async function recordManagerPinFailure(staffId: string, prevFailCount: number): Promise<void> {
  const fails = prevFailCount + 1;
  await recordStaffPinFailure(
    staffId,
    fails,
    fails >= PIN_FAIL_LIMIT ? new Date(Date.now() + PIN_LOCK_MS) : null,
  );
  if (fails >= PIN_FAIL_LIMIT) {
    throw new ManagerPinError("PIN_LOCKED");
  }
}

/**
 * Unified manager verification: login + PIN, permission matrix, outlet assignment.
 */
export async function verifyManagerForOperation(input: {
  organizationId: string;
  outletId: string;
  operationType: ManagerOperationType;
  managerLogin: string;
  managerPin: string;
}): Promise<VerifiedManagerForOperation> {
  const login = input.managerLogin?.trim();
  const pin = input.managerPin?.trim();
  if (!login || !pin) {
    throw new ManagerPinError("MANAGER_PIN_REQUIRED");
  }

  const resolved = await resolveActiveStaffByLogin(input.organizationId, login);
  if (!resolved.ok) {
    throw new ManagerPinError("INVALID_MANAGER_PIN");
  }
  const staff = resolved.staff;

  if (isPinLocked(staff)) {
    throw new ManagerPinError("PIN_LOCKED");
  }

  const outletAllowed = await hasStaffOutletAccess(input.organizationId, staff.id, input.outletId);
  if (!outletAllowed) {
    await recordManagerPinFailure(staff.id, staff.pinFailCount);
    throw new ManagerPinError("INVALID_MANAGER_PIN");
  }

  const perms = await resolveStaffPermissionsForRoster(input.organizationId, staff.id);
  const required = permissionForManagerOperation(input.operationType);
  if (!perms.includes(required)) {
    await recordManagerPinFailure(staff.id, staff.pinFailCount);
    throw new ManagerPinError("INVALID_MANAGER_PIN");
  }

  const linkedUser = await resolveLinkedStaffUserByCpEmployment(
    prisma,
    input.organizationId,
    staff.cpEmploymentId,
  );
  if (!linkedUser) {
    await recordManagerPinFailure(staff.id, staff.pinFailCount);
    throw new ManagerPinError("INVALID_MANAGER_PIN");
  }

  const client = orchestratorStaffAuthClientFromEnv();
  const pinOk = await verifyRosterPinWithOrchestrator({
    client,
    organizationId: input.organizationId,
    linkedUser,
    pin,
  });
  if (!pinOk) {
    await recordManagerPinFailure(staff.id, staff.pinFailCount);
    throw new ManagerPinError("INVALID_MANAGER_PIN");
  }

  await clearStaffPinFailures(staff.id);
  return {
    staffRosterId: staff.id,
    staffCode: staff.staffCode,
    fullName: staff.fullName,
    login: linkedUser.login,
  };
}