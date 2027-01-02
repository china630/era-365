import {
  orchestratorStaffAuthClientFromEnv,
  resolveLinkedStaffUserByCpEmployment,
  verifyRosterPinWithOrchestrator,
} from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import {
  clearStaffPinFailures,
  pinMatches,
  recordStaffPinFailure,
} from "@/lib/labor-pin";

const PIN_FAIL_LIMIT = 5;
const PIN_LOCK_MS = 5 * 60 * 1000;

export function isStaffPinLocked(staff: { pinLockedUntil: Date | null }): boolean {
  return Boolean(staff.pinLockedUntil && staff.pinLockedUntil.getTime() > Date.now());
}

export async function recordStaffPinAttemptFailure(staff: {
  id: string;
  pinFailCount: number;
}): Promise<{ locked: boolean }> {
  const fails = staff.pinFailCount + 1;
  await recordStaffPinFailure(
    staff.id,
    fails,
    fails >= PIN_FAIL_LIMIT ? new Date(Date.now() + PIN_LOCK_MS) : null,
  );
  return { locked: fails >= PIN_FAIL_LIMIT };
}

/** Timing-safe denial when staff is unknown (pin still verified against dummy hash). */
export async function denyUnknownStaffPin(pin: string): Promise<void> {
  await pinMatches(null, pin);
}

export type StaffPinVerifyResult =
  | { ok: true }
  | { ok: false; error: "PIN_LOCKED" | "INVALID_LOGIN_OR_PIN"; status: number };

/**
 * Verify roster PIN via orchestrator; apply lockout on failures for known staff.
 */
export async function verifyStaffRosterPinWithOrchestrator(
  organizationId: string,
  staff: {
    id: string;
    cpEmploymentId: string | null;
    pinFailCount: number;
    pinLockedUntil: Date | null;
  },
  pin: string,
): Promise<StaffPinVerifyResult> {
  if (isStaffPinLocked(staff)) {
    return { ok: false, error: "PIN_LOCKED", status: 429 };
  }

  const linkedUser = await resolveLinkedStaffUserByCpEmployment(
    prisma,
    organizationId,
    staff.cpEmploymentId,
  );
  if (!linkedUser) {
    const denied = await recordStaffPinAttemptFailure(staff);
    return {
      ok: false,
      error: denied.locked ? "PIN_LOCKED" : "INVALID_LOGIN_OR_PIN",
      status: denied.locked ? 429 : 401,
    };
  }

  const client = orchestratorStaffAuthClientFromEnv();
  const pinOk = await verifyRosterPinWithOrchestrator({
    client,
    organizationId,
    linkedUser,
    pin,
  });
  if (!pinOk) {
    const denied = await recordStaffPinAttemptFailure(staff);
    return {
      ok: false,
      error: denied.locked ? "PIN_LOCKED" : "INVALID_LOGIN_OR_PIN",
      status: denied.locked ? 429 : 401,
    };
  }

  await clearStaffPinFailures(staff.id);
  return { ok: true };
}