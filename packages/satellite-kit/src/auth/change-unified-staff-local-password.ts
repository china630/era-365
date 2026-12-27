import { prismaStaffUserSubOrControlPlane } from "./prisma-staff-sub-where";
import { verifyStaffCredentialsWithOrchestrator } from "./orchestrator-staff-auth";
import { orchestratorStaffAuthClientFromEnv } from "./unified-industry-staff-login";
import { setOrchestratorStaffPlainPassword } from "./provision-orchestrator-staff";

export const UNIFIED_LOCAL_PASSWORD_MIN_LENGTH = 8;

export class UnifiedLocalPasswordError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "UnifiedLocalPasswordError";
    this.status = status;
  }
}

type StaffUserRow = {
  id: string;
  login: string;
  email?: string | null;
  status: string;
  controlPlaneUserId?: string | null;
  organizationId?: string | null;
};

type UserDb = {
  user: {
    findFirst(args: {
      where: { AND: Array<Record<string, unknown>> };
    }): Promise<StaffUserRow | null>;
    update(args: {
      where: { id: string };
      data: { sessionVersion?: number; passwordHash?: string };
    }): Promise<unknown>;
  };
};

const SSO_NO_PASSWORD = "sso:no-password";

/**
 * Self-service password change: verify current credentials at orchestrator, set new password there only.
 */
export async function changeUnifiedStaffLocalPassword(input: {
  prisma: unknown;
  sessionSub: string;
  identifier: string;
  organizationId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const next = input.newPassword;
  if (next.trim().length < UNIFIED_LOCAL_PASSWORD_MIN_LENGTH) {
    throw new UnifiedLocalPasswordError(
      `New password must be at least ${UNIFIED_LOCAL_PASSWORD_MIN_LENGTH} characters`,
      400,
    );
  }
  const db = input.prisma as UserDb;
  const user = await db.user.findFirst({
    where: {
      AND: [prismaStaffUserSubOrControlPlane(input.sessionSub)],
    },
  });
  if (!user || user.status !== "ACTIVE") {
    throw new UnifiedLocalPasswordError("Unauthorized", 401);
  }

  const client = orchestratorStaffAuthClientFromEnv();
  try {
    await verifyStaffCredentialsWithOrchestrator(client, {
      identifier: input.identifier.trim() || user.login,
      password: input.currentPassword,
      organizationId: input.organizationId,
    });
  } catch {
    throw new UnifiedLocalPasswordError("Current password is incorrect", 401);
  }

  const cpUserId = user.controlPlaneUserId?.trim() || input.sessionSub.trim();
  const { sessionVersion } = await setOrchestratorStaffPlainPassword({
    userId: cpUserId,
    plainPassword: next,
    client,
  });

  await db.user.update({
    where: { id: user.id },
    data: { sessionVersion, passwordHash: SSO_NO_PASSWORD },
  });
}