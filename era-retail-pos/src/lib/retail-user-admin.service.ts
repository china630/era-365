import {
  rollbackOrchestratorStaffAccount,
  StaffCredentialSyncError,
  staffCredentialClassForRoleCode,
  syncOrchestratorStaffTierOnRoleChange,
  upsertOrchestratorStaffAccount,
} from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";

const SSO_NO_PASSWORD = "sso:no-password";

export async function listUsersForOrganization(organizationId: string) {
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
      role: { select: { code: true, name: true } },
    },
  });
}

export async function findRoleByCode(organizationId: string, roleCode: string) {
  return prisma.role.findFirst({ where: { organizationId, code: roleCode } });
}

export async function findUserWithRole(organizationId: string, userId: string) {
  return prisma.user.findFirst({
    where: { id: userId, organizationId },
    include: { role: { select: { id: true, code: true } } },
  });
}

export async function patchOrganizationUser(
  organizationId: string,
  userId: string,
  input: {
    roleId?: string;
    status?: "ACTIVE" | "DISABLED";
    fullName?: string;
    password?: string;
  },
) {
  const existing = await findUserWithRole(organizationId, userId);
  if (!existing) return null;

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
    const role = await prisma.role.findFirst({
      where: { id: input.roleId, organizationId },
      select: { code: true },
    });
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
    include: { role: { select: { code: true, name: true } } },
  });
}

/** @deprecated Use patchOrganizationUser for credential-aware updates. */
export async function updateUserAdmin(
  userId: string,
  data: {
    roleId?: string;
    status?: "ACTIVE" | "DISABLED";
    fullName?: string;
  },
) {
  return prisma.user.update({
    where: { id: userId },
    data: {
      ...(data.roleId ? { roleId: data.roleId } : {}),
      ...(data.status ? { status: data.status } : {}),
      ...(data.fullName ? { fullName: data.fullName } : {}),
    },
  });
}

export async function findUserByLogin(organizationId: string, login: string) {
  return prisma.user.findFirst({
    where: { organizationId, login },
    select: { id: true },
  });
}

export async function createLocalUser(data: {
  organizationId: string;
  login: string;
  fullName: string;
  password: string;
  roleId: string;
}) {
  const role = await prisma.role.findFirst({
    where: { id: data.roleId, organizationId: data.organizationId },
    select: { code: true },
  });
  let platformUserId: string;
  try {
    const cp = await upsertOrchestratorStaffAccount({
      organizationId: data.organizationId,
      login: data.login,
      plainPassword: data.password,
      staffCredentialClass: staffCredentialClassForRoleCode(role?.code),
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
        organizationId: data.organizationId,
        login: data.login,
        fullName: data.fullName,
        passwordHash: SSO_NO_PASSWORD,
        controlPlaneUserId: platformUserId,
        roleId: data.roleId,
        status: "ACTIVE",
      },
    });
  } catch (err) {
    await rollbackOrchestratorStaffAccount(platformUserId).catch(() => undefined);
    throw err;
  }
}

export async function listUserLogins(input: {
  organizationId: string;
  q: string;
  from: string;
  to: string;
}) {
  return prisma.userLogin.findMany({
    where: {
      organizationId: input.organizationId,
      ...(input.q
        ? {
            OR: [
              { login: { contains: input.q, mode: "insensitive" } },
              { user: { fullName: { contains: input.q, mode: "insensitive" } } },
            ],
          }
        : {}),
      ...(input.from || input.to
        ? {
            createdAt: {
              ...(input.from ? { gte: new Date(`${input.from}T00:00:00.000Z`) } : {}),
              ...(input.to ? { lte: new Date(`${input.to}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { user: { select: { fullName: true, login: true } } },
  });
}