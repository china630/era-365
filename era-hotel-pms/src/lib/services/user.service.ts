import {
  rollbackOrchestratorStaffAccount,
  runWithSatelliteTenant,
  StaffCredentialSyncError,
  staffCredentialClassForRoleCode,
  syncOrchestratorStaffTierOnRoleChange,
  upsertOrchestratorStaffAccount,
} from '@era/satellite-kit';
import { bakuDayBounds } from '@era/satellite-kit/time';
import { prisma } from '@/lib/prisma';
import {
  ALL_PERMISSIONS,
  effectiveRolePermissions,
  ROLE_CODES,
  type Permission,
} from '@/lib/auth/permissions';
import { isPlatformSuperAdminUser } from '@/lib/auth/platform-super-admin';
import { checkSeatQuota } from '@/lib/licensing/client';
import { requestOrganizationId } from '@/lib/request-organization';
import { clientIp } from '@/lib/satellite-audit';

const SSO_NO_PASSWORD = 'sso:no-password';

export async function listUsers() {
  return prisma.user.findMany({
    include: { role: true },
    orderBy: { fullName: 'asc' },
  });
}

export async function createUser(input: {
  login: string;
  fullName: string;
  password: string;
  roleId: string;
  email?: string;
  department?: string;
}) {
  const organizationId = requestOrganizationId();
  const existing = await prisma.user.findFirst({
    where: { organizationId, login: input.login },
  });
  if (existing) throw new Error('Login already exists');

  const role = await prisma.role.findUnique({ where: { id: input.roleId } });
  if (!role) throw new Error('Role not found');

  if (role.code !== ROLE_CODES.FINANCIAL_AUDITOR) {
    const quota = await checkSeatQuota({
      organizationId,
      satelliteType: 'hotel_pms',
    });
    if (!quota.allowed) {
      const err = new Error(quota.message ?? 'Seat quota exceeded');
      (err as Error & { code?: string }).code = 'QUOTA_EXCEEDED';
      throw err;
    }
  }

  let platformUserId: string;
  try {
    const cp = await upsertOrchestratorStaffAccount({
      organizationId,
      login: input.login,
      plainPassword: input.password,
      email: input.email,
      staffCredentialClass: staffCredentialClassForRoleCode(role.code),
    });
    platformUserId = cp.userId;
  } catch (err) {
    const message =
      err instanceof StaffCredentialSyncError
        ? err.message
        : 'Control plane staff account create failed';
    throw Object.assign(new Error(message), { status: 502 });
  }

  try {
    const user = await prisma.user.create({
      data: {
        id: platformUserId,
        organizationId,
        login: input.login,
        fullName: input.fullName,
        passwordHash: SSO_NO_PASSWORD,
        controlPlaneUserId: platformUserId,
        roleId: input.roleId,
        email: input.email,
        department: input.department,
        status: 'ACTIVE',
      },
      include: { role: true },
    });
    return user;
  } catch (err) {
    await rollbackOrchestratorStaffAccount(platformUserId).catch(() => undefined);
    throw err;
  }
}

export async function updateUser(
  id: string,
  input: {
    fullName?: string;
    password?: string;
    roleId?: string;
    email?: string | null;
    department?: string | null;
    status?: 'ACTIVE' | 'DISABLED';
  },
) {
  const existing = await prisma.user.findUnique({
    where: { id },
    include: { role: true },
  });
  if (!existing) throw new Error('User not found');
  if (existing.passwordHash === SSO_NO_PASSWORD && input.password) {
    // allowed — password lives in orchestrator
  }
  if (existing.cpEmploymentId && input.password) {
    throw Object.assign(new Error('Workforce login password is set at provision'), { status: 400 });
  }
  if (
    existing.cpEmploymentId &&
    input.fullName != null &&
    input.fullName !== existing.fullName
  ) {
    throw Object.assign(new Error('Workforce login name is set at provision'), { status: 400 });
  }

  let nextRoleCode: string | null = existing.role?.code ?? null;
  if (input.roleId && input.roleId !== existing.roleId) {
    const role = await prisma.role.findUnique({ where: { id: input.roleId } });
    if (!role) throw new Error('Role not found');
    nextRoleCode = role.code;
  }

  const data: {
    fullName?: string;
    roleId?: string;
    email?: string | null;
    department?: string | null;
    status?: 'ACTIVE' | 'DISABLED';
    sessionVersion?: number;
  } = {};
  if (input.fullName != null) data.fullName = input.fullName;
  if (input.roleId != null) data.roleId = input.roleId;
  if (input.email !== undefined) data.email = input.email;
  if (input.department !== undefined) data.department = input.department;
  if (input.status != null) data.status = input.status;

  const cpId = existing.controlPlaneUserId?.trim() || existing.id;
  const roleOrPasswordChange =
    (input.roleId != null && input.roleId !== existing.roleId) ||
    Boolean(input.password?.trim());

  if (roleOrPasswordChange) {
    try {
      const sync = await syncOrchestratorStaffTierOnRoleChange({
        organizationId: requestOrganizationId(),
        login: existing.login,
        platformUserId: cpId,
        previousRoleCode: existing.role?.code,
        nextRoleCode,
        plainPassword: input.password,
      });
      if (sync.sessionVersion != null) data.sessionVersion = sync.sessionVersion;
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number((err as { status: number }).status)
          : 502;
      const message =
        err instanceof Error
          ? err.message
          : 'Control plane staff credential sync failed';
      throw Object.assign(new Error(message), { status });
    }
  }

  return prisma.user.update({
    where: { id },
    data,
    include: { role: true },
  });
}

export async function listUserLogins(opts: { q?: string; from?: string; to?: string; limit?: number } = {}) {
  let from = opts.from?.trim();
  let to = opts.to?.trim();
  if (from && to && from > to) {
    const swap = from;
    from = to;
    to = swap;
  }
  const createdAt: { gte?: Date; lt?: Date } = {};
  if (from) createdAt.gte = bakuDayBounds(from).start;
  if (to) createdAt.lt = bakuDayBounds(to).end;
  const q = opts.q?.trim();
  return prisma.userLogin.findMany({
    where: {
      ...(createdAt.gte || createdAt.lt ? { createdAt } : {}),
      ...(q
        ? {
            OR: [
              { login: { contains: q, mode: 'insensitive' } },
              { user: { fullName: { contains: q, mode: 'insensitive' } } },
              { ipAddress: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: opts.limit ?? 200,
    include: { user: { select: { fullName: true, login: true } } },
  });
}

export async function recordUserLogin(
  user: { id: string; organizationId: string; login: string },
  request: { headers: { get(name: string): string | null } },
) {
  await runWithSatelliteTenant({ organizationId: user.organizationId }, async () => {
    await prisma.userLogin.create({
      data: {
        userId: user.id,
        organizationId: user.organizationId,
        login: user.login,
        ipAddress: clientIp(request),
      },
    });
  });
}

export async function getUserPermissions(user: {
  login: string;
  email?: string | null;
  role: { code: string; permissionsJson: unknown };
}): Promise<Permission[]> {
  if (isPlatformSuperAdminUser({ email: user.email, login: user.login })) {
    return [...ALL_PERMISSIONS];
  }
  const permissionsJson =
    typeof user.role.permissionsJson === "string"
      ? user.role.permissionsJson
      : JSON.stringify(user.role.permissionsJson ?? []);
  return effectiveRolePermissions(user.role.code, permissionsJson);
}