import {
  StaffCredentialSyncError,
  syncOrchestratorStaffTierOnRoleChange,
} from "./provision-orchestrator-staff";

export type StaffUserForRoleCredentialSync = {
  id: string;
  login: string;
  controlPlaneUserId?: string | null;
  role: { id: string; code: string };
};

export function rethrowStaffCredentialSyncError(err: unknown): never {
  if (err instanceof Error) {
    const record = err as Error & { status?: unknown; code?: unknown };
    const status =
      typeof record.status === "number" && Number.isFinite(record.status)
        ? record.status
        : err instanceof StaffCredentialSyncError
          ? 502
          : 502;
    throw Object.assign(new Error(err.message), {
      status,
      ...(typeof record.code === "string" ? { code: record.code } : {}),
      name: err.name,
    });
  }
  throw Object.assign(new Error("Control plane staff credential sync failed"), { status: 502 });
}

/**
 * Runs orchestrator credential/tier sync before a local role assignment. No-op when the role
 * is unchanged and no password is supplied.
 */
export async function assignUserRoleWithStaffCredentialSync(input: {
  organizationId: string;
  user: StaffUserForRoleCredentialSync;
  nextRole: { id: string; code: string };
  plainPassword?: string | null;
  assignLocal: (
    userId: string,
    roleId: string,
    extra?: { sessionVersion?: number },
  ) => Promise<unknown>;
}): Promise<{ sessionVersion?: number }> {
  const roleChanged = input.user.role.code !== input.nextRole.code;
  const plain = input.plainPassword?.trim() ?? "";
  const cpId = input.user.controlPlaneUserId?.trim() || input.user.id;

  if (!roleChanged && !plain) {
    await input.assignLocal(input.user.id, input.nextRole.id);
    return {};
  }

  try {
    const sync = await syncOrchestratorStaffTierOnRoleChange({
      organizationId: input.organizationId,
      login: input.user.login,
      platformUserId: cpId,
      previousRoleCode: input.user.role.code,
      nextRoleCode: input.nextRole.code,
      plainPassword: input.plainPassword,
    });
    await input.assignLocal(input.user.id, input.nextRole.id, {
      sessionVersion: sync.sessionVersion,
    });
    return sync;
  } catch (err) {
    rethrowStaffCredentialSyncError(err);
  }
}