/** Orchestrator staff `User.id` (JWT `sub` after unified auth). */
export const ORCHESTRATOR_STAFF_USER_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class StaffProvisionMissingOrchestratorIdError extends Error {
  readonly code = "STAFF_PROVISION_MISSING_ORCH_ID" as const;
  constructor() {
    super("Orchestrator staff user id is required for satellite provisioning");
    this.name = "StaffProvisionMissingOrchestratorIdError";
  }
}

export class StaffProvisionOrchestratorUserIdMismatchError extends Error {
  readonly code = "STAFF_PROVISION_ORCH_ID_MISMATCH" as const;
  constructor(existingId: string, orchestratorUserId: string) {
    super(
      `Satellite user id ${existingId} does not match orchestrator user ${orchestratorUserId}`,
    );
    this.name = "StaffProvisionOrchestratorUserIdMismatchError";
  }
}

export function isOrchestratorStaffUserId(id: string): boolean {
  return ORCHESTRATOR_STAFF_USER_ID_RE.test(id.trim());
}

/** Orch JWT `sub` from an existing row; never treat legacy local PK as orchestrator id. */
export function existingControlPlaneUserIdForProvision(
  existing: { controlPlaneUserId?: string | null } | null | undefined,
): string | undefined {
  const cp = existing?.controlPlaneUserId?.trim() ?? "";
  return isOrchestratorStaffUserId(cp) ? cp : undefined;
}

/**
 * Resolve satellite `User.id` for STAFF_PROVISIONED (must equal orchestrator user id).
 * @throws StaffProvisionMissingOrchestratorIdError | StaffProvisionOrchestratorUserIdMismatchError
 */
export function resolveStaffProvisionUserKeys(input: {
  mode: "create" | "update";
  existingUserId?: string | null;
  controlPlaneUserId: string | undefined | null;
}): { userId: string; controlPlaneUserId: string } {
  const cpId = input.controlPlaneUserId?.trim() ?? "";
  if (!isOrchestratorStaffUserId(cpId)) {
    throw new StaffProvisionMissingOrchestratorIdError();
  }
  if (input.mode === "create") {
    return { userId: cpId, controlPlaneUserId: cpId };
  }
  const existingId = input.existingUserId?.trim() ?? "";
  if (!existingId) {
    throw new StaffProvisionMissingOrchestratorIdError();
  }
  if (existingId === cpId) {
    return { userId: cpId, controlPlaneUserId: cpId };
  }
  if (isOrchestratorStaffUserId(existingId)) {
    throw new StaffProvisionOrchestratorUserIdMismatchError(existingId, cpId);
  }
  // Legacy cuid PK: keep local id until SQL migration; sync controlPlaneUserId for session OR-match.
  return { userId: existingId, controlPlaneUserId: cpId };
}