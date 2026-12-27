import { hashPassword, verifyPassword } from "./password";
import { prismaStaffUserSubOrControlPlane } from "./prisma-staff-sub-where";
import {
  resolveControlPlaneBearerToken,
  resolveOrchestratorBaseUrl,
} from "../tenancy/resolve-orchestrator-url";
import { syncStaffCredentialToControlPlane } from "./orchestrator-staff-auth";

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
  passwordHash: string;
  status: string;
  controlPlaneUserId?: string | null;
};

type UserDb = {
  user: {
    findFirst(args: {
      where: { AND: Array<Record<string, unknown>> };
    }): Promise<StaffUserRow | null>;
    update(args: {
      where: { id: string };
      data: { passwordHash: string };
    }): Promise<unknown>;
  };
};

/**
 * Change satellite-local password and push replace to orchestrator unified registry.
 * `sessionSub` is JWT `sub` (orchestrator UUID or legacy local id).
 */
export async function changeUnifiedStaffLocalPassword(input: {
  prisma: unknown;
  sessionSub: string;
  currentPassword: string;
  newPassword: string;
  label?: string;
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
  if (user.passwordHash === "sso:no-password") {
    throw new UnifiedLocalPasswordError("SSO accounts have no local password", 403);
  }
  const ok = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!ok) {
    throw new UnifiedLocalPasswordError("Current password is incorrect", 401);
  }
  const passwordHash = await hashPassword(next);
  await db.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });
  const cpUserId = user.controlPlaneUserId?.trim() || input.sessionSub.trim();
  if (ORCH_USER_UUID_RE.test(cpUserId)) {
    await syncStaffCredentialToControlPlane(
      {
        controlPlaneBaseUrl: resolveOrchestratorBaseUrl(),
        serviceToken: resolveControlPlaneBearerToken(),
      },
      {
      userId: cpUserId,
      passwordHash,
      mode: "replace",
      label: input.label,
      },
    );
  }
}

const ORCH_USER_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;