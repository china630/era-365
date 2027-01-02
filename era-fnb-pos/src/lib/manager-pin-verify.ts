import { prisma } from "@/lib/prisma";
import {
  clearStaffPinFailures,
  pinMatches,
  recordStaffPinFailure,
} from "@/lib/labor-pin";
import { ManagerPinError } from "@/lib/services/ticket-payment-route-error";
import { isCardAndPinMode, resolveStaffAuthMode } from "@/lib/staff-auth-mode";

const PIN_FAIL_LIMIT = 5;
const PIN_LOCK_MS = 5 * 60 * 1000;

export type VerifiedManager = { staffCode: string; fullName: string; staffRosterId: string };

function isPinLocked(row: { pinLockedUntil: Date | null }): boolean {
  return Boolean(row.pinLockedUntil && row.pinLockedUntil.getTime() > Date.now());
}

/**
 * Manager approval PIN (IKRAM/ZAY/reasons). Applies per-manager lockout fields on the roster.
 */
export async function verifyManagerPinWithLockout(
  organizationId: string,
  managerPin: string | undefined,
  scope?: { outletId?: string | null },
): Promise<VerifiedManager> {
  const pin = managerPin?.trim();
  if (!pin) throw new ManagerPinError("MANAGER_PIN_REQUIRED");

  const authMode = await resolveStaffAuthMode({
    org: organizationId,
    outlet: scope?.outletId ?? null,
  });
  if (isCardAndPinMode(authMode)) {
    throw new ManagerPinError("MANAGER_CARD_REQUIRED");
  }

  const managers = await prisma.staffRoster.findMany({
    where: { organizationId, active: true, pinRole: "MANAGER" },
    select: {
      id: true,
      staffCode: true,
      fullName: true,
      pinHash: true,
      pinFailCount: true,
      pinLockedUntil: true,
    },
  });

  for (const row of managers) {
    if (isPinLocked(row)) continue;
    const match = await pinMatches(row.pinHash, pin);
    if (match.ok) {
      await clearStaffPinFailures(row.id);
      if (match.upgradedHash) {
        await prisma.staffRoster.update({
          where: { id: row.id },
          data: { pinHash: match.upgradedHash },
        });
      }
      return { staffCode: row.staffCode, fullName: row.fullName, staffRosterId: row.id };
    }
  }

  const unlocked = managers.filter((row) => !isPinLocked(row));
  if (unlocked.length === 0) {
    throw new ManagerPinError("INVALID_MANAGER_PIN");
  }

  for (const row of unlocked) {
    const fails = row.pinFailCount + 1;
    await recordStaffPinFailure(
      row.id,
      fails,
      fails >= PIN_FAIL_LIMIT ? new Date(Date.now() + PIN_LOCK_MS) : null,
    );
  }

  if (unlocked.some((row) => row.pinFailCount + 1 >= PIN_FAIL_LIMIT)) {
    throw new ManagerPinError("PIN_LOCKED");
  }
  throw new ManagerPinError("INVALID_MANAGER_PIN");
}