import { createHash, timingSafeEqual } from "crypto";
import {
  hashStaffPin as hashStaffPinScrypt,
  isStaffPinHash,
  verifyStaffPin,
} from "@era/satellite-kit/auth/staff-pin";
import { prisma } from "@/lib/prisma";

const LEGACY_SHA256_RE = /^[a-f0-9]{64}$/i;
const DUMMY_LEGACY = createHash("sha256").update("timing-pad").digest("hex");
const DUMMY_SCRYPT =
  "0123456789abcdef0123456789abcdef:707ebfa6d16e2552e246bf9ff39fbc430c5273fb53bfc09981924061550daf365beb7ae026ab4a456fb5b585c624960e937cbfb1666bc7be7db82119f045f165";

/** Prefer kit scrypt; export name kept for F&B call sites. */
export async function hashStaffPin(pin: string): Promise<string> {
  return hashStaffPinScrypt(pin);
}

function legacySha256Hex(pin: string): string {
  return createHash("sha256").update(pin).digest("hex");
}

function legacyPinMatches(storedHash: string, pin: string): boolean {
  const derived = Buffer.from(legacySha256Hex(pin), "hex");
  const stored = Buffer.from(
    storedHash.length === DUMMY_LEGACY.length ? storedHash : DUMMY_LEGACY,
    "hex",
  );
  if (stored.length !== derived.length) return false;
  return timingSafeEqual(stored, derived) && LEGACY_SHA256_RE.test(storedHash);
}

/**
 * Accepts scrypt (`salt:hex`) and legacy SHA-256 hex64.
 * Returns whether the PIN matched and, when legacy matched, the upgraded scrypt hash.
 */
export async function pinMatches(
  storedHash: string | null | undefined,
  pin: string,
): Promise<{ ok: boolean; upgradedHash?: string }> {
  if (!storedHash) {
    await verifyStaffPin(pin || "timing-pad", DUMMY_SCRYPT);
    return { ok: false };
  }
  if (isStaffPinHash(storedHash)) {
    const ok = await verifyStaffPin(pin, storedHash);
    return { ok };
  }
  if (LEGACY_SHA256_RE.test(storedHash)) {
    const ok = legacyPinMatches(storedHash, pin);
    if (!ok) return { ok: false };
    return { ok: true, upgradedHash: await hashStaffPin(pin) };
  }
  await verifyStaffPin(pin || "timing-pad", DUMMY_SCRYPT);
  return { ok: false };
}

export function listActiveStaffRoster() {
  return prisma.staffRoster.findMany({
    where: { active: true },
    select: {
      id: true,
      staffCode: true,
      fullName: true,
      pinRole: true,
      outletId: true,
      globalPersonId: true,
      accessCardHash: true,
      accessCardLast4: true,
      accessCardBoundAt: true,
    },
  }).then((rows) =>
    rows.map(({ accessCardHash, accessCardLast4, accessCardBoundAt, ...rest }) => ({
      ...rest,
      hasAccessCard: Boolean(accessCardHash),
      accessCardLast4: accessCardLast4 ?? null,
      accessCardBoundAt: accessCardBoundAt ? accessCardBoundAt.toISOString() : null,
    })),
  );
}

export function countActiveWaitersForOrg(organizationId: string) {
  return prisma.staffRoster.count({
    where: { organizationId, active: true, pinRole: "WAITER" },
  });
}

export async function upsertStaffRosterRow(data: {
  organizationId: string;
  staffCode: string;
  fullName: string;
  pinHash: string;
  pinRole: "CASHIER" | "WAITER" | "KITCHEN" | "MANAGER";
  outletId: string;
  globalPersonId?: string;
  cpEmploymentId?: string | null;
}) {
  const { organizationId, staffCode, ...rest } = data;
  const row = await prisma.staffRoster.upsert({
    where: {
      organizationId_staffCode: { organizationId, staffCode },
    },
    create: {
      organizationId,
      staffCode,
      ...rest,
    },
    update: {
      fullName: rest.fullName,
      pinHash: rest.pinHash,
      pinRole: rest.pinRole,
      outletId: rest.outletId,
      globalPersonId: rest.globalPersonId,
      active: true,
      ...(data.cpEmploymentId !== undefined ? { cpEmploymentId: data.cpEmploymentId } : {}),
    },
  });
  const { ensureStaffOutletProjectionForRoster } = await import(
    "@/lib/staff-outlet-access.service"
  );
  await ensureStaffOutletProjectionForRoster(row);
  if (data.cpEmploymentId?.trim()) {
    const outlet = await prisma.outlet.findFirst({
      where: { id: rest.outletId, organizationId },
      select: { code: true },
    });
    if (outlet) {
      try {
        const { replaceStaffOutletsOnCp } = await import("@/lib/cp-fnb-staff-outlet.client");
        await replaceStaffOutletsOnCp({
          organizationId,
          employmentId: data.cpEmploymentId.trim(),
          outletCodes: [outlet.code],
          primaryOutletCode: outlet.code,
        });
      } catch (err) {
        console.warn(
          "[fnb-pos] roster upsert orchestrator staff-outlet sync skipped:",
          err instanceof Error ? err.message : err,
        );
      }
    }
  }
  return row;
}

export function findStaffRosterByStaffCode(staffCode: string) {
  return prisma.staffRoster.findFirst({
    where: { staffCode },
  });
}

export function createPinClockEvent(data: {
  staffCode: string;
  staffRosterId?: string;
  outletId?: string;
  eventType: "CLOCK_IN" | "CLOCK_OUT";
}) {
  return prisma.pinClockEvent.create({
    data: {
      staffCode: data.staffCode,
      staffRosterId: data.staffRosterId ?? null,
      outletId: data.outletId ?? null,
      eventType: data.eventType,
    },
  });
}

export function findActiveStaffByIdForOrg(staffId: string, organizationId: string) {
  return prisma.staffRoster.findFirst({
    where: {
      id: staffId,
      organizationId,
      active: true,
    },
  });
}

export function findStaffByIdForOrg(staffId: string, organizationId: string) {
  return prisma.staffRoster.findFirst({
    where: { id: staffId, organizationId },
  });
}

export function findStaffByAccessCardHash(organizationId: string, accessCardHash: string) {
  return prisma.staffRoster.findFirst({
    where: { organizationId, accessCardHash },
  });
}

export function bindStaffAccessCard(
  staffId: string,
  accessCardHash: string,
  accessCardLast4: string,
  accessCardBoundAt: Date,
) {
  return prisma.staffRoster.update({
    where: { id: staffId },
    data: { accessCardHash, accessCardLast4, accessCardBoundAt },
  });
}

export function revokeStaffAccessCard(staffId: string) {
  return prisma.staffRoster.update({
    where: { id: staffId },
    data: { accessCardHash: null, accessCardLast4: null, accessCardBoundAt: null },
  });
}

export function recordStaffPinFailure(
  staffId: string,
  pinFailCount: number,
  pinLockedUntil: Date | null,
) {
  return prisma.staffRoster.update({
    where: { id: staffId },
    data: { pinFailCount, pinLockedUntil },
  });
}

export function clearStaffPinFailures(staffId: string) {
  return prisma.staffRoster.update({
    where: { id: staffId },
    data: { pinFailCount: 0, pinLockedUntil: null },
  });
}

export function upgradeStaffPinHash(staffId: string, pinHash: string) {
  return prisma.staffRoster.update({
    where: { id: staffId },
    data: { pinHash },
  });
}

export function listTerminalStaffRoster(organizationId: string, outletId: string) {
  return prisma.staffRoster.findMany({
    where: { organizationId, outletId, active: true },
    select: { id: true, fullName: true },
    orderBy: { fullName: "asc" },
  });
}
