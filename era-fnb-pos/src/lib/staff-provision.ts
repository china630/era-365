import {
  isSatelliteStaffDeactivated,
  isSatelliteStaffProvisioned,
  satelliteStaffDeactivatedSchema,
  satelliteStaffProvisionedSchema,
} from "@era/contracts";
import {
  applyStaffProvisionLocalUser,
  applyStaffProvisionOrchestratorCredentialSync,
  resolveStaffSecret,
  StaffPinRequiredError,
} from "@era/satellite-kit";

const SSO_NO_PASSWORD = "sso:no-password";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import {
  ensureSystemFnbRoles,
  resolveFnbEdition,
} from "@/lib/auth/ensure-system-fnb-roles";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import {
  isSystemFnbRoleCode,
  roleCodeToPinRole,
} from "@/lib/auth/permissions";

export class SatelliteLoginTakenError extends Error {
  readonly code = "LOGIN_TAKEN" as const;
  constructor(login: string) {
    super(`Login already taken: ${login}`);
    this.name = "SatelliteLoginTakenError";
  }
}

export class UnknownSatelliteRoleError extends Error {
  readonly code = "UNKNOWN_SATELLITE_ROLE" as const;
  constructor(satelliteRole: string) {
    super(`Unknown satellite role: ${satelliteRole}`);
    this.name = "UnknownSatelliteRoleError";
  }
}

async function resolveUserForLogin(args: {
  cpEmploymentId: string;
  login: string;
  organizationId: string;
}) {
  const byCp = await prisma.user.findFirst({
    where: { cpEmploymentId: args.cpEmploymentId },
  });
  if (byCp) return { existing: byCp, mode: "update" as const };
  const byLogin = await prisma.user.findFirst({
    where: { login: args.login, organizationId: args.organizationId },
  });
  if (
    byLogin?.cpEmploymentId &&
    byLogin.cpEmploymentId !== args.cpEmploymentId
  ) {
    throw new SatelliteLoginTakenError(args.login);
  }
  if (byLogin) return { existing: byLogin, mode: "update" as const };
  return { existing: null, mode: "create" as const };
}

export async function handleStaffProvisionEvent(event: unknown) {
  /** T3 ops cache: fullName from STAFF_PROVISIONED is display-only; MDM is identity SoR. */
  if (isSatelliteStaffProvisioned(event)) {
    const parsed = satelliteStaffProvisionedSchema.parse(event);
    const p = parsed.payload;
    const organizationId = requestOrganizationId();

    const profile = await getFnbOrgProfile(organizationId);
    const edition = resolveFnbEdition(profile.edition);
    await ensureSystemFnbRoles(prisma, organizationId, edition);

    const code = p.satelliteRole.trim();
    const role = await prisma.role.findFirst({
      where: { organizationId, code },
    });
    if (!role) throw new UnknownSatelliteRoleError(p.satelliteRole);

    const pinRole = isSystemFnbRoleCode(role.code)
      ? roleCodeToPinRole(role.code)
      : role.code;
    const login = p.login ?? `emp-${p.staffCode.toLowerCase()}`;
    const cpEmploymentId = p.cpEmploymentId;
    const globalPersonId = parsed.globalPersonId ?? null;

    const resolved = await resolveUserForLogin({
      cpEmploymentId,
      login,
      organizationId,
    });

    const plainPin = p.pin?.trim();
    let previousRoleCode: string | null | undefined;
    if (resolved.mode === "update" && resolved.existing) {
      const prevRole = await prisma.role.findUnique({
        where: { id: resolved.existing.roleId },
        select: { code: true },
      });
      previousRoleCode = prevRole?.code;
    }
    let controlPlaneUserId: string | undefined =
      resolved.mode === "update"
        ? resolved.existing?.controlPlaneUserId ?? resolved.existing?.id
        : undefined;
    let sessionVersion: number | undefined;
    if (plainPin || resolved.mode === "update") {
      const cpSync = await applyStaffProvisionOrchestratorCredentialSync({
        organizationId,
        login,
        nextRoleCode: role.code,
        mode: resolved.mode,
        existingControlPlaneUserId: controlPlaneUserId,
        previousRoleCode,
        plainPin,
      });
      controlPlaneUserId = cpSync.controlPlaneUserId ?? controlPlaneUserId;
      sessionVersion = cpSync.sessionVersion;
    }

    let passwordHash: string | undefined;
    try {
      ({ passwordHash } = await resolveStaffSecret(p));
    } catch (err) {
      if (!(err instanceof StaffPinRequiredError) || resolved.mode === "create") {
        throw err;
      }
    }

    const rosterByCp = await prisma.staffRoster.findFirst({
      where: { cpEmploymentId },
    });
    const rosterByCode =
      rosterByCp ??
      (await prisma.staffRoster.findFirst({
        where: { staffCode: p.staffCode, organizationId },
      }));

    const rosterPatch = {
      fullName: p.fullName,
      ...(passwordHash ? { pinHash: passwordHash } : {}),
      pinRole,
      globalPersonId,
      cpEmploymentId,
      active: true,
      ...(p.financeEmployeeId ? { financeEmployeeId: p.financeEmployeeId } : {}),
    };
    if (rosterByCode) {
      await prisma.staffRoster.update({
        where: { id: rosterByCode.id },
        data: rosterPatch,
      });
    } else {
      if (!passwordHash) throw new StaffPinRequiredError();
      await prisma.staffRoster.create({
        data: {
          organizationId,
          staffCode: p.staffCode,
          fullName: p.fullName,
          pinHash: passwordHash,
          pinRole,
          globalPersonId,
          cpEmploymentId,
          active: true,
          ...(p.financeEmployeeId
            ? { financeEmployeeId: p.financeEmployeeId }
            : {}),
        },
      });
    }

    if (!passwordHash && !plainPin && resolved.mode === "create") {
      throw new StaffPinRequiredError();
    }

    const provisioned = await applyStaffProvisionLocalUser({
      mode: resolved.mode,
      existingUserId: resolved.existing?.id,
      controlPlaneUserId,
      onLegacyLocalUserId: async (localUserId) => {
        await prisma.user.update({
          where: { id: localUserId },
          data: { status: "DISABLED" },
        });
      },
      updateExisting: async ({ controlPlaneUserId: orchUserId }) => {
        if (!resolved.existing) return;
        await prisma.user.update({
          where: { id: resolved.existing.id },
          data: {
            login,
            fullName: p.fullName,
            globalPersonId,
            cpEmploymentId,
            passwordHash: SSO_NO_PASSWORD,
            status: "ACTIVE",
            roleId: role.id,
            controlPlaneUserId: orchUserId,
            ...(sessionVersion != null ? { sessionVersion } : {}),
          },
        });
      },
      createNew: async ({ userId, controlPlaneUserId: orchUserId }) => {
        await prisma.user.create({
          data: {
            id: userId,
            controlPlaneUserId: orchUserId,
            organizationId,
            login,
            fullName: p.fullName,
            passwordHash: SSO_NO_PASSWORD,
            roleId: role.id,
            globalPersonId,
            cpEmploymentId,
            isCrossSystem: true,
            ...(sessionVersion != null ? { sessionVersion } : {}),
            ...(p.financeEmployeeId ? { financeEmployeeId: p.financeEmployeeId } : {}),
          },
        });
      },
    });
    return provisioned;
  }

  if (isSatelliteStaffDeactivated(event)) {
    const parsed = satelliteStaffDeactivatedSchema.parse(event);
    const p = parsed.payload;
    const organizationId = requestOrganizationId();
    const target = await resolveUserForDeactivate({
      satelliteUserId: p.satelliteUserId,
      cpEmploymentId: p.cpEmploymentId,
      organizationId,
    });
    if (!target) return { ok: true };
    await prisma.user.updateMany({
      where: { id: target.id },
      data: { status: "INACTIVE" },
    });
    await prisma.staffRoster.updateMany({
      where: { cpEmploymentId: p.cpEmploymentId },
      data: { active: false },
    });
    return { ok: true };
  }

  throw new Error("Unsupported staff provision event");
}

export class SatelliteTargetAmbiguousError extends Error {
  readonly code = "TARGET_AMBIGUOUS" as const;
  constructor(cpEmploymentId: string) {
    super(`Multiple users for cpEmploymentId=${cpEmploymentId}`);
    this.name = "SatelliteTargetAmbiguousError";
  }
}

async function resolveUserForDeactivate(args: {
  satelliteUserId?: string;
  cpEmploymentId: string;
  organizationId: string;
}): Promise<{ id: string } | null> {
  if (args.satelliteUserId) {
    const byId = await prisma.user.findFirst({
      where: { id: args.satelliteUserId },
      select: { id: true },
    });
    return byId;
  }
  const matches = await prisma.user.findMany({
    where: {
      organizationId: args.organizationId,
      cpEmploymentId: args.cpEmploymentId,
    },
    select: { id: true },
    take: 2,
  });
  if (matches.length === 0) return null;
  if (matches.length > 1) {
    throw new SatelliteTargetAmbiguousError(args.cpEmploymentId);
  }
  return matches[0]!;
}
