import {
  assignUserRoleWithStaffCredentialSync,
  rollbackOrchestratorStaffAccount,
  StaffCredentialSyncError,
  staffCredentialClassForRoleCode,
  syncOrchestratorStaffTierOnRoleChange,
  upsertOrchestratorStaffAccount,
} from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-crm-roles";

const SSO_NO_PASSWORD = "sso:no-password";

export async function listOrgUsers(organizationId: string) {
  return prisma.user.findMany({
    where: { organizationId },
    orderBy: { login: "asc" },
    select: {
      id: true,
      login: true,
      fullName: true,
      status: true,
      isCrossSystem: true,
      cpEmploymentId: true,
      positionTitle: true,
      lastLoginAt: true,
      role: { select: { id: true, code: true, name: true } },
    },
  });
}

export async function findOrgRoleByCode(organizationId: string, code: string) {
  return prisma.role.findFirst({ where: { organizationId, code } });
}

export async function findOrgRoleById(organizationId: string, roleId: string) {
  return prisma.role.findFirst({ where: { id: roleId, organizationId } });
}

export async function findOrgUserWithRole(
  userId: string,
  organizationId: string,
) {
  return prisma.user.findFirst({
    where: { id: userId, organizationId },
    include: { role: { select: { id: true, code: true, name: true } } },
  });
}

export async function assignUserRole(userId: string, roleId: string) {
  await prisma.user.update({ where: { id: userId }, data: { roleId } });
}

export async function assignOrganizationUserRole(
  organizationId: string,
  userId: string,
  roleId: string,
  plainPassword?: string | null,
) {
  const user = await findOrgUserWithRole(userId, organizationId);
  if (!user) {
    throw Object.assign(new Error("User not found"), { status: 404 });
  }
  const role = await findOrgRoleById(organizationId, roleId);
  if (!role) {
    throw Object.assign(new Error("Role not found"), { status: 400 });
  }
  await assignUserRoleWithStaffCredentialSync({
    organizationId,
    user: {
      id: user.id,
      login: user.login,
      controlPlaneUserId: user.controlPlaneUserId,
      role: { id: user.role.id, code: user.role.code },
    },
    nextRole: { id: role.id, code: role.code },
    plainPassword,
    assignLocal: async (uid, rid, extra) => {
      await prisma.user.update({
        where: { id: uid },
        data: {
          roleId: rid,
          ...(extra?.sessionVersion != null
            ? { sessionVersion: extra.sessionVersion }
            : {}),
        },
      });
    },
  });
}

export async function createOrgUser(input: {
  organizationId: string;
  login: string;
  fullName: string;
  password: string;
  roleId: string;
  email?: string;
}) {
  await ensureSystemRoles(prisma, input.organizationId);
  const login = input.login.trim().toLowerCase();
  const existing = await prisma.user.findFirst({
    where: { organizationId: input.organizationId, login },
  });
  if (existing) {
    const err = new Error("Login already exists");
    (err as Error & { code?: string }).code = "LOGIN_TAKEN";
    throw err;
  }
  const role = await findOrgRoleById(input.organizationId, input.roleId);
  if (!role) {
    throw new Error("Role not found");
  }

  let platformUserId: string;
  try {
    const cp = await upsertOrchestratorStaffAccount({
      organizationId: input.organizationId,
      login,
      plainPassword: input.password,
      email: input.email,
      staffCredentialClass: staffCredentialClassForRoleCode(role.code),
    });
    platformUserId = cp.userId;
  } catch (err) {
    const message =
      err instanceof StaffCredentialSyncError
        ? err.message
        : "Control plane staff account create failed";
    throw Object.assign(new Error(message), { status: 502 });
  }

  try {
    return await prisma.user.create({
      data: {
        id: platformUserId,
        organizationId: input.organizationId,
        login,
        fullName: input.fullName.trim(),
        passwordHash: SSO_NO_PASSWORD,
        controlPlaneUserId: platformUserId,
        roleId: role.id,
        email: input.email?.trim() || null,
        status: "ACTIVE",
        isCrossSystem: false,
      },
      include: { role: { select: { id: true, code: true, name: true } } },
    });
  } catch (err) {
    await rollbackOrchestratorStaffAccount(platformUserId).catch(() => undefined);
    throw err;
  }
}

export async function updateOrgUser(
  organizationId: string,
  userId: string,
  input: {
    fullName?: string;
    password?: string;
    roleId?: string;
    status?: "ACTIVE" | "DISABLED";
  },
) {
  const existing = await findOrgUserWithRole(userId, organizationId);
  if (!existing) return null;

  if (existing.cpEmploymentId && input.password) {
    throw Object.assign(
      new Error("Workforce login password is set at provision"),
      { status: 400 },
    );
  }
  if (
    existing.cpEmploymentId &&
    input.fullName != null &&
    input.fullName !== existing.fullName
  ) {
    throw Object.assign(
      new Error("Workforce login name is set at provision"),
      { status: 400 },
    );
  }

  let nextRoleCode: string | null = existing.role?.code ?? null;
  if (input.roleId && input.roleId !== existing.roleId) {
    const role = await findOrgRoleById(organizationId, input.roleId);
    if (!role) throw new Error("Role not found");
    nextRoleCode = role.code;
  }

  const data: {
    fullName?: string;
    roleId?: string;
    status?: string;
    sessionVersion?: number;
  } = {};
  if (input.fullName != null && !existing.cpEmploymentId) {
    data.fullName = input.fullName.trim();
  }
  if (input.roleId != null) data.roleId = input.roleId;
  if (input.status != null) data.status = input.status;
  const cpId = existing.controlPlaneUserId?.trim() || existing.id;
  const roleOrPasswordChange =
    (input.roleId != null && input.roleId !== existing.roleId) ||
    Boolean(input.password?.trim());

  if (roleOrPasswordChange) {
    try {
      const sync = await syncOrchestratorStaffTierOnRoleChange({
        organizationId,
        login: existing.login,
        platformUserId: cpId,
        previousRoleCode: existing.role?.code,
        nextRoleCode,
        plainPassword: input.password,
      });
      if (sync.sessionVersion != null) data.sessionVersion = sync.sessionVersion;
    } catch (err) {
      const status =
        err && typeof err === "object" && "status" in err
          ? Number((err as { status: number }).status)
          : 502;
      const message =
        err instanceof Error ? err.message : "Control plane staff credential sync failed";
      throw Object.assign(new Error(message), { status });
    }
  }

  return prisma.user.update({
    where: { id: userId },
    data,
    include: { role: { select: { id: true, code: true, name: true } } },
  });
}