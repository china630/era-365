import { parseAccessCardPayload } from "@/lib/access-card/parse";
import { hashAccessCard } from "@/lib/access-card/hash";
import {
  bindStaffAccessCard,
  findStaffByAccessCardHash,
  findStaffByIdForOrg,
  revokeStaffAccessCard,
} from "@/lib/labor-pin";
import { recordFbAudit } from "@/lib/satellite-audit";
import {
  denyUnknownStaffPin,
  verifyStaffRosterPinWithOrchestrator,
} from "@/lib/staff-floor-pin-verify";

export type AccessCardAuthOk = {
  ok: true;
  staff: NonNullable<Awaited<ReturnType<typeof findStaffByIdForOrg>>>;
};

export type AccessCardAuthFail = {
  ok: false;
  status: number;
  error: string;
};

function locked(staff: { pinLockedUntil: Date | null }): boolean {
  return Boolean(staff.pinLockedUntil && staff.pinLockedUntil.getTime() > Date.now());
}

export async function resolveStaffFromAccessCard(input: {
  organizationId: string;
  outletId: string | null;
  payload: string;
}): Promise<AccessCardAuthOk | AccessCardAuthFail> {
  const parsed = parseAccessCardPayload(input.payload);
  if (!parsed.ok) {
    return { ok: false, status: 401, error: "CARD_UNKNOWN" };
  }
  const hash = hashAccessCard(input.organizationId, parsed.canonical);
  const staff = await findStaffByAccessCardHash(input.organizationId, hash);
  if (!staff) {
    return { ok: false, status: 401, error: "CARD_UNKNOWN" };
  }
  if (!staff.active) {
    return { ok: false, status: 403, error: "STAFF_INACTIVE" };
  }
  const outletId = input.outletId?.trim() ?? "";
  if (!outletId) {
    return { ok: false, status: 400, error: "TERMINAL_NO_OUTLET" };
  }
  const { hasStaffOutletAccess } = await import("@/lib/staff-outlet-access.service");
  const ok = await hasStaffOutletAccess(input.organizationId, staff.id, outletId);
  if (!ok) {
    return { ok: false, status: 401, error: "CARD_UNKNOWN" };
  }
  if (locked(staff)) {
    return { ok: false, status: 429, error: "PIN_LOCKED" };
  }
  return { ok: true, staff };
}

/** Card-only identification — mint sessions only when org mode is card_or_pin. */
export async function authenticateStaffAccessCard(input: {
  organizationId: string;
  outletId: string | null;
  payload: string;
}): Promise<AccessCardAuthOk | AccessCardAuthFail> {
  return resolveStaffFromAccessCard(input);
}

export async function authenticateStaffAccessCardAndPin(input: {
  organizationId: string;
  outletId: string | null;
  payload: string;
  pin: string;
}): Promise<AccessCardAuthOk | AccessCardAuthFail> {
  const resolved = await resolveStaffFromAccessCard({
    organizationId: input.organizationId,
    outletId: input.outletId,
    payload: input.payload,
  });
  if (!resolved.ok) {
    if (resolved.error === "CARD_UNKNOWN") {
      await denyUnknownStaffPin(input.pin);
    }
    return resolved;
  }

  const pinResult = await verifyStaffRosterPinWithOrchestrator(
    input.organizationId,
    resolved.staff,
    input.pin,
  );
  if (!pinResult.ok) {
    return { ok: false, status: pinResult.status, error: pinResult.error };
  }
  return { ok: true, staff: resolved.staff };
}

export async function bindAccessCardToStaff(input: {
  organizationId: string;
  staffId: string;
  payload: string;
  actorUserId?: string | null;
  request?: { headers: { get(name: string): string | null } };
}): Promise<
  | { ok: true; hasAccessCard: true; accessCardLast4: string; rebound: boolean }
  | AccessCardAuthFail
> {
  const parsed = parseAccessCardPayload(input.payload);
  if (!parsed.ok) {
    return { ok: false, status: 400, error: "CARD_INVALID" };
  }
  const staff = await findStaffByIdForOrg(input.staffId, input.organizationId);
  if (!staff) return { ok: false, status: 404, error: "STAFF_NOT_FOUND" };

  const hash = hashAccessCard(input.organizationId, parsed.canonical);
  const holder = await findStaffByAccessCardHash(input.organizationId, hash);
  if (holder && holder.id !== staff.id) {
    return { ok: false, status: 409, error: "CARD_DUPLICATE" };
  }
  const rebound = Boolean(staff.accessCardHash);
  await bindStaffAccessCard(staff.id, hash, parsed.last4, new Date());
  await recordFbAudit(
    { userId: input.actorUserId, request: input.request },
    "StaffRoster",
    staff.id,
    rebound ? "ACCESS_CARD_REBIND" : "ACCESS_CARD_BIND",
    { last4: parsed.last4, kind: parsed.kind },
  );
  return { ok: true, hasAccessCard: true, accessCardLast4: parsed.last4, rebound };
}

export async function revokeAccessCardFromStaff(input: {
  organizationId: string;
  staffId: string;
  actorUserId?: string | null;
  request?: { headers: { get(name: string): string | null } };
}): Promise<{ ok: true; hasAccessCard: false } | AccessCardAuthFail> {
  const staff = await findStaffByIdForOrg(input.staffId, input.organizationId);
  if (!staff) return { ok: false, status: 404, error: "STAFF_NOT_FOUND" };
  const last4 = staff.accessCardLast4;
  await revokeStaffAccessCard(staff.id);
  await recordFbAudit(
    { userId: input.actorUserId, request: input.request },
    "StaffRoster",
    staff.id,
    "ACCESS_CARD_REVOKE",
    { last4: last4 ?? null },
  );
  return { ok: true, hasAccessCard: false };
}

export function publicCardStatus(staff: {
  accessCardHash?: string | null;
  accessCardLast4?: string | null;
}) {
  return {
    hasAccessCard: Boolean(staff.accessCardHash),
    accessCardLast4: staff.accessCardLast4 ?? null,
  };
}
