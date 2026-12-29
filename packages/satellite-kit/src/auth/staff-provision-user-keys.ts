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

/** Local cuid primary key not yet migrated to orchestrator UUID (ADR §4.1). */
export class StaffProvisionLegacyLocalUserIdError extends Error {
  readonly code = "STAFF_PROVISION_LEGACY_LOCAL_USER_ID" as const;
  readonly localUserId: string;
  constructor(localUserId: string) {
    super(
      `Satellite user ${localUserId} still has a local primary key; run unified-auth user id migration before reprovisioning`,
    );
    this.name = "StaffProvisionLegacyLocalUserIdError";
    this.localUserId = localUserId;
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

/**
 * Resolve satellite `User.id` for STAFF_PROVISIONED (must equal orchestrator user id).
 * @throws StaffProvisionMissingOrchestratorIdError | StaffProvisionLegacyLocalUserIdError | StaffProvisionOrchestratorUserIdMismatchError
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
  throw new StaffProvisionLegacyLocalUserIdError(existingId);
}