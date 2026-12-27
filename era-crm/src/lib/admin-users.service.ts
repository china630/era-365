import {
  rollbackOrchestratorStaffAccount,
  StaffCredentialSyncError,
  setOrchestratorStaffPlainPassword,
  staffCredentialClassForRoleCode,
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

  let promotedRoleCode: string | null = null;
  if (input.roleId && input.roleId !== existing.roleId) {
    const role = await findOrgRoleById(organizationId, input.roleId);
    if (!role) throw new Error("Role not found");
    promotedRoleCode = role.code;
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
  const effectiveRoleCode = promotedRoleCode ?? existing.role?.code ?? null;
  const credentialClass = staffCredentialClassForRoleCode(effectiveRoleCode);
  const cpId = existing.controlPlaneUserId?.trim() || existing.id;
  if (promotedRoleCode && !input.password) {
    try {
      await upsertOrchestratorStaffAccount({
        organizationId,
        login: existing.login,
        platformUserId: cpId,
        staffCredentialClass: credentialClass,
      });
    } catch (err) {
      const message =
        err instanceof StaffCredentialSyncError
          ? err.message
          : "Control plane staff credential tier sync failed";
      throw Object.assign(new Error(message), { status: 502 });
    }
  }
  if (input.password && input.password.length >= 6) {
    try {
      const { sessionVersion } = await setOrchestratorStaffPlainPassword({
        userId: cpId,
        plainPassword: input.password,
        staffCredentialClass: credentialClass,
      });
      data.sessionVersion = sessionVersion;
    } catch (err) {
      const message =
        err instanceof StaffCredentialSyncError
          ? err.message
          : "Control plane password update failed";
      throw Object.assign(new Error(message), { status: 502 });
    }
  }

  return prisma.user.update({
    where: { id: userId },
    data,
    include: { role: { select: { id: true, code: true, name: true } } },
  });
}