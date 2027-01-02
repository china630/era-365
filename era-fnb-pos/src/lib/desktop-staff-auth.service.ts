import {
  orchestratorStaffAuthClientFromEnv,
  resolveLinkedStaffUserByCpEmployment,
  verifyRosterPinWithOrchestrator,
} from "@era/satellite-kit";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  clearStaffPinFailures,
  findActiveStaffByIdForOrg,
  pinMatches,
  recordStaffPinFailure,
} from "@/lib/labor-pin";
import { resolveActiveStaffByLogin } from "@/lib/staff-roster-login";
import { ensurePinClockInForStaff } from "@/lib/pin-clock-in";
import { assertPinLoginQuota } from "@/lib/fnb-quota";
import { mintStaffPinSession } from "@/lib/staff-pin-session";
import { hasStaffOutletAccess } from "@/lib/staff-outlet-access.service";
import { recordFbAudit } from "@/lib/satellite-audit";
import { PERMISSIONS, effectiveRolePermissions, pinRoleToCode } from "@/lib/auth/permissions";
import { getFnbSetting } from "@/lib/fnb-settings";
import { isCardAndPinMode } from "@/lib/staff-auth-mode";
import { resolveStaffFromAccessCard } from "@/lib/access-card/service";
import { verifyStaffRosterPinWithOrchestrator } from "@/lib/staff-floor-pin-verify";
import { resolveFnbEdition } from "@/lib/auth/ensure-system-fnb-roles";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { findPinRoleByCode } from "@/lib/fnb-roles";
import { ensureFnbSystemRoles } from "@/lib/fnb-auth.service";

const PIN_FAIL_LIMIT = 5;
const PIN_LOCK_MS = 5 * 60 * 1000;

const pinDigits = z.string().regex(/^\d+$/).min(4).max(8);

export type DesktopStaffAuthOk = {
  ok: true;
  token: string;
  user: {
    id: string;
    login: string;
    fullName: string;
    role: string;
    permissions: string[];
  };
};

export type DesktopStaffAuthFail = {
  ok: false;
  error: string;
  status: number;
};

export type DesktopStaffAuthResult = DesktopStaffAuthOk | DesktopStaffAuthFail;

function invalidLoginOrPin(locked: boolean): DesktopStaffAuthFail {
  return {
    ok: false,
    error: locked ? "PIN_LOCKED" : "INVALID_LOGIN_OR_PIN",
    status: locked ? 429 : 401,
  };
}

async function denyInvalidPin(staff: { id: string; pinFailCount: number } | null, pin: string) {
  await pinMatches(null, pin);
  if (!staff) return { locked: false as const };
  const fails = staff.pinFailCount + 1;
  await recordStaffPinFailure(
    staff.id,
    fails,
    fails >= PIN_FAIL_LIMIT ? new Date(Date.now() + PIN_LOCK_MS) : null,
  );
  return { locked: fails >= PIN_FAIL_LIMIT };
}

function parseDesktopPinBody(body: Record<string, unknown>): {
  login?: string;
  pin: string;
  staffId?: string;
  card?: string;
  conflict: boolean;
} {
  const loginRaw = typeof body.login === "string" ? body.login.trim() : "";
  const staffId = typeof body.staffId === "string" ? body.staffId.trim() : "";
  const cardRaw = typeof body.card === "string" ? body.card.trim() : "";
  const pinRaw = typeof body.pin === "string" ? body.pin : "";
  const pinParsed = pinDigits.safeParse(pinRaw);
  const pin = pinParsed.success ? pinParsed.data : "";
  const conflict = Boolean(loginRaw && staffId);
  return {
    login: loginRaw || undefined,
    pin,
    staffId: staffId || undefined,
    card: cardRaw || undefined,
    conflict,
  };
}

async function verifyStaffPinWithOrch(
  organizationId: string,
  staff: { cpEmploymentId: string | null },
  pin: string,
): Promise<boolean> {
  const linkedUser = await resolveLinkedStaffUserByCpEmployment(
    prisma,
    organizationId,
    staff.cpEmploymentId,
  );
  if (!linkedUser) return false;
  const client = orchestratorStaffAuthClientFromEnv();
  return verifyRosterPinWithOrchestrator({
    client,
    organizationId,
    linkedUser,
    pin,
  });
}

type DesktopPinInput = {
  organizationId: string;
  deviceOutletId: string | null;
  body: Record<string, unknown>;
  clientIp: string;
  legacyStaffIdPinEnabled: boolean;
  auditRequest?: { headers: { get(name: string): string | null } };
};

type VerifiedDesktopStaff = {
  staff: NonNullable<Awaited<ReturnType<typeof findActiveStaffByIdForOrg>>>;
  permissions: string[];
  roleCode: string;
};

function isDesktopStaffAuthFail(
  value: DesktopStaffAuthFail | VerifiedDesktopStaff,
): value is DesktopStaffAuthFail {
  return "ok" in value && value.ok === false;
}

async function permissionsForStaff(
  organizationId: string,
  staff: { pinRole: string },
): Promise<{ permissions: string[]; roleCode: string }> {
  const profile = await getFnbOrgProfile(organizationId);
  const edition = resolveFnbEdition(profile.edition);
  await ensureFnbSystemRoles(organizationId, edition);
  const roleCode = pinRoleToCode(staff.pinRole);
  const role = await findPinRoleByCode(organizationId, roleCode);
  const permissions = role
    ? effectiveRolePermissions(role.code, role.permissionsJson, edition)
    : [];
  return { permissions, roleCode };
}

async function resolveVerifiedDesktopPinStaff(
  input: DesktopPinInput,
): Promise<DesktopStaffAuthFail | VerifiedDesktopStaff> {
  const outletId = input.deviceOutletId?.trim() ?? "";
  if (!outletId) {
    return { ok: false, error: "TERMINAL_NO_OUTLET", status: 400 };
  }

  assertPinLoginQuota(input.clientIp);
  const parsed = parseDesktopPinBody(input.body);
  if (parsed.conflict || !parsed.pin) {
    return invalidLoginOrPin(false);
  }

  const authMode = await getFnbSetting("staff.authMode", {
    org: input.organizationId,
    outlet: outletId,
  });
  if (isCardAndPinMode(authMode)) {
    if (!parsed.card) {
      return { ok: false, error: "CARD_REQUIRED", status: 401 };
    }
    const fromCard = await resolveStaffFromAccessCard({
      organizationId: input.organizationId,
      outletId,
      payload: parsed.card,
    });
    if (!fromCard.ok) {
      return { ok: false, error: fromCard.error, status: fromCard.status };
    }
    const pinResult = await verifyStaffRosterPinWithOrchestrator(
      input.organizationId,
      fromCard.staff,
      parsed.pin,
    );
    if (!pinResult.ok) {
      return {
        ok: false,
        error: pinResult.error,
        status: pinResult.status,
      };
    }
    const { permissions, roleCode } = await permissionsForStaff(input.organizationId, fromCard.staff);
    return { staff: fromCard.staff, permissions, roleCode };
  }

  let staff: Awaited<ReturnType<typeof findActiveStaffByIdForOrg>> | null = null;

  if (parsed.staffId) {
    if (!input.legacyStaffIdPinEnabled) {
      return invalidLoginOrPin(false);
    }
    staff = await findActiveStaffByIdForOrg(parsed.staffId, input.organizationId);
    if (!staff) {
      const denied = await denyInvalidPin(null, parsed.pin);
      return invalidLoginOrPin(denied.locked);
    }
  } else {
    const login = parsed.login?.trim() ?? "";
    if (!login || login.length > 80) {
      const denied = await denyInvalidPin(null, parsed.pin);
      return invalidLoginOrPin(denied.locked);
    }
    const resolved = await resolveActiveStaffByLogin(input.organizationId, login);
    if (!resolved.ok) {
      if (resolved.reason === "AMBIGUOUS" && input.auditRequest) {
        await recordFbAudit(
          { userId: "system", request: input.auditRequest },
          "User",
          "login-ambiguous",
          "DESKTOP_PIN_LOGIN_AMBIGUOUS",
          { loginNormalized: login.toLowerCase() },
        );
      }
      const denied = await denyInvalidPin(null, parsed.pin);
      return invalidLoginOrPin(denied.locked);
    }
    staff = resolved.staff;
  }

  if (!staff.active) {
    const denied = await denyInvalidPin(staff, parsed.pin);
    return invalidLoginOrPin(denied.locked);
  }

  const outletAllowed = await hasStaffOutletAccess(input.organizationId, staff.id, outletId);
  if (!outletAllowed) {
    const denied = await denyInvalidPin(staff, parsed.pin);
    return invalidLoginOrPin(denied.locked);
  }

  if (staff.pinLockedUntil && staff.pinLockedUntil.getTime() > Date.now()) {
    return { ok: false, error: "PIN_LOCKED", status: 429 };
  }

  const pinOk = await verifyStaffPinWithOrch(input.organizationId, staff, parsed.pin);
  if (!pinOk) {
    const denied = await denyInvalidPin(staff, parsed.pin);
    return invalidLoginOrPin(denied.locked);
  }

  const { permissions, roleCode } = await permissionsForStaff(input.organizationId, staff);
  return { staff, permissions, roleCode };
}

export async function authenticateDesktopStaffPin(input: DesktopPinInput): Promise<DesktopStaffAuthResult> {
  const verified = await resolveVerifiedDesktopPinStaff(input);
  if (isDesktopStaffAuthFail(verified)) return verified;

  const outletId = input.deviceOutletId!.trim();
  const { staff, permissions, roleCode } = verified;

  await clearStaffPinFailures(staff.id);
  await ensurePinClockInForStaff({
    organizationId: input.organizationId,
    staffRosterId: staff.id,
    staffCode: staff.staffCode,
    outletId,
  });

  const minted = await mintStaffPinSession({
    staff,
    organizationId: input.organizationId,
    sessionOutletId: outletId,
  });

  return {
    ok: true,
    token: minted.token,
    user: {
      id: staff.id,
      login: minted.user.login,
      fullName: staff.fullName,
      role: roleCode,
      permissions,
    },
  };
}

export async function verifyDesktopManagerPin(
  input: DesktopPinInput,
): Promise<{ ok: true } | DesktopStaffAuthFail> {
  const outletId = input.deviceOutletId?.trim() ?? "";
  if (!outletId) {
    return { ok: false, error: "TERMINAL_NO_OUTLET", status: 400 };
  }

  const authMode = await getFnbSetting("staff.authMode", {
    org: input.organizationId,
    outlet: outletId,
  });
  const parsed = parseDesktopPinBody(input.body);
  if (!parsed.pin) {
    return invalidLoginOrPin(false);
  }

  if (isCardAndPinMode(authMode)) {
    if (!parsed.card) {
      return { ok: false, error: "CARD_REQUIRED", status: 401 };
    }
    const fromCard = await resolveStaffFromAccessCard({
      organizationId: input.organizationId,
      outletId,
      payload: parsed.card,
    });
    if (!fromCard.ok) {
      return { ok: false, error: "INVALID_LOGIN_OR_PIN", status: 401 };
    }
    const pinResult = await verifyStaffRosterPinWithOrchestrator(
      input.organizationId,
      fromCard.staff,
      parsed.pin,
    );
    if (!pinResult.ok) {
      return { ok: false, error: pinResult.error, status: pinResult.status };
    }
    const { permissions } = await permissionsForStaff(input.organizationId, fromCard.staff);
    if (!permissions.includes(PERMISSIONS.TICKETS_VOID)) {
      return { ok: false, error: "FORBIDDEN", status: 403 };
    }
    return { ok: true };
  }

  const verified = await resolveVerifiedDesktopPinStaff(input);
  if (isDesktopStaffAuthFail(verified)) return verified;
  if (!verified.permissions.includes(PERMISSIONS.TICKETS_VOID)) {
    return { ok: false, error: "FORBIDDEN", status: 403 };
  }
  await clearStaffPinFailures(verified.staff.id);
  return { ok: true };
}

export async function listDesktopStaffForManager(
  organizationId: string,
  outletId: string,
): Promise<
  {
    id: string;
    staffCode: string;
    fullName: string;
    pinRole: string;
    hasAccessCard: boolean;
    accessCardLast4: string | null;
  }[]
> {
  const accessRows = await prisma.staffOutletAccess.findMany({
    where: {
      organizationId,
      outletId,
      outlet: { active: true },
      staff: { active: true },
    },
    select: { staffId: true },
  });
  const staffIds = [...new Set(accessRows.map((r) => r.staffId))];
  if (staffIds.length === 0) return [];

  const staff = await prisma.staffRoster.findMany({
    where: { organizationId, id: { in: staffIds }, active: true },
    select: {
      id: true,
      staffCode: true,
      fullName: true,
      pinRole: true,
      accessCardHash: true,
      accessCardLast4: true,
    },
    orderBy: { fullName: "asc" },
  });

  return staff.map((row) => ({
    id: row.id,
    staffCode: row.staffCode,
    fullName: row.fullName,
    pinRole: row.pinRole,
    hasAccessCard: Boolean(row.accessCardHash),
    accessCardLast4: row.accessCardLast4,
  }));
}