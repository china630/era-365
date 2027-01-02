import { resolveLinkedStaffUserByCpEmployment } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { recordStaffPinFailure } from "@/lib/labor-pin";
import { resolveActiveStaffByLogin } from "@/lib/staff-roster-login";
import { resolveStaffPermissionsForRoster } from "@/lib/staff-roster-permissions";
import { hasStaffOutletAccess } from "@/lib/staff-outlet-access.service";
import { resolveStaffFromAccessCard } from "@/lib/access-card/service";
import { resolveStaffAuthMode, isCardAndPinMode } from "@/lib/staff-auth-mode";
import {
  isStaffPinLocked,
  verifyStaffRosterPinWithOrchestrator,
} from "@/lib/staff-floor-pin-verify";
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
  managerLogin?: string;
  managerPin: string;
  managerCard?: string;
}): Promise<VerifiedManagerForOperation> {
  const pin = input.managerPin?.trim();
  const login = input.managerLogin?.trim() ?? "";
  const card = input.managerCard?.trim() ?? "";
  if (!pin) {
    throw new ManagerPinError("MANAGER_PIN_REQUIRED");
  }

  const authMode = await resolveStaffAuthMode({
    org: input.organizationId,
    outlet: input.outletId,
  });
  const cardAndPin = isCardAndPinMode(authMode);

  const staff = cardAndPin
    ? await (async () => {
        if (!card) {
          throw new ManagerPinError("MANAGER_PIN_REQUIRED");
        }
        const fromCard = await resolveStaffFromAccessCard({
          organizationId: input.organizationId,
          outletId: input.outletId,
          payload: card,
        });
        if (!fromCard.ok) {
          throw new ManagerPinError("INVALID_MANAGER_PIN");
        }
        return fromCard.staff;
      })()
    : await (async () => {
        if (!login) {
          throw new ManagerPinError("MANAGER_PIN_REQUIRED");
        }
        const resolved = await resolveActiveStaffByLogin(input.organizationId, login);
        if (!resolved.ok) {
          throw new ManagerPinError("INVALID_MANAGER_PIN");
        }
        return resolved.staff;
      })();

  if (isStaffPinLocked(staff)) {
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

  const pinResult = await verifyStaffRosterPinWithOrchestrator(
    input.organizationId,
    staff,
    pin,
  );
  if (!pinResult.ok) {
    if (pinResult.error === "PIN_LOCKED") {
      throw new ManagerPinError("PIN_LOCKED");
    }
    await recordManagerPinFailure(staff.id, staff.pinFailCount);
    throw new ManagerPinError("INVALID_MANAGER_PIN");
  }

  return {
    staffRosterId: staff.id,
    staffCode: staff.staffCode,
    fullName: staff.fullName,
    login: linkedUser.login,
  };
}