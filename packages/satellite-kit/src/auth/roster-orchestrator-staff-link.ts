import {
  verifyStaffCredentialsWithOrchestrator,
  type OrchestratorStaffAuthClientOptions,
} from "./orchestrator-staff-auth";

export type LinkedStaffUserRow = {
  id: string;
  login: string;
  controlPlaneUserId?: string | null;
};

type LinkedStaffUserDb = {
  user: {
    findFirst(args: {
      where: { organizationId: string; cpEmploymentId: string };
      select: { id: true; login: true; controlPlaneUserId: true };
    }): Promise<LinkedStaffUserRow | null>;
  };
};

/**
 * F&B roster rows link to Orchestrator credentials via `users.cp_employment_id`, not `staffCode`.
 */
export async function resolveLinkedStaffUserByCpEmployment(
  prisma: unknown,
  organizationId: string,
  cpEmploymentId: string | null | undefined,
): Promise<LinkedStaffUserRow | null> {
  const cpId = cpEmploymentId?.trim();
  if (!cpId) return null;
  const db = prisma as LinkedStaffUserDb;
  return db.user.findFirst({
    where: { organizationId, cpEmploymentId: cpId },
    select: { id: true, login: true, controlPlaneUserId: true },
  });
}

export function rosterPinSessionPrincipal(input: {
  rosterStaffId: string;
  rosterStaffCode: string;
  linkedUser: LinkedStaffUserRow | null;
}): { sessionSub: string; sessionLogin: string } {
  const sessionSub =
    input.linkedUser?.controlPlaneUserId?.trim() ||
    input.linkedUser?.id ||
    input.rosterStaffId;
  const sessionLogin = input.linkedUser?.login?.trim() || input.rosterStaffCode;
  return { sessionSub, sessionLogin };
}

/**
 * Verify a roster/tablet PIN against Orchestrator using the staff **login** identifier (never staffCode).
 */
export async function verifyRosterPinWithOrchestrator(input: {
  client: OrchestratorStaffAuthClientOptions;
  organizationId: string;
  linkedUser: LinkedStaffUserRow | null;
  pin: string;
}): Promise<boolean> {
  const identifier = input.linkedUser?.login?.trim();
  if (!identifier) return false;
  try {
    await verifyStaffCredentialsWithOrchestrator(input.client, {
      organizationId: input.organizationId,
      identifier,
      password: input.pin,
    });
    return true;
  } catch {
    return false;
  }
}