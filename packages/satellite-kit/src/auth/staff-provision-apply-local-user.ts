import {
  isOrchestratorStaffUserId,
  resolveStaffProvisionUserKeys,
} from "./staff-provision-user-keys";

/** Run STAFF_PROVISIONED local `User` row create/update with orchestrator-aligned primary key. */
export async function applyStaffProvisionLocalUser(input: {
  mode: "create" | "update";
  existingUserId?: string | null;
  controlPlaneUserId: string | undefined | null;
  /** Optional: log/flag legacy local PK still pending SQL migration (must not deactivate user). */
  onLegacyLocalUserId?: (localUserId: string) => Promise<void>;
  updateExisting: (keys: {
    userId: string;
    controlPlaneUserId: string;
  }) => Promise<void>;
  createNew: (keys: { userId: string; controlPlaneUserId: string }) => Promise<void>;
}): Promise<{ satelliteUserId: string }> {
  const keys = resolveStaffProvisionUserKeys({
    mode: input.mode,
    existingUserId: input.existingUserId,
    controlPlaneUserId: input.controlPlaneUserId,
  });
  if (input.mode === "update" && !isOrchestratorStaffUserId(keys.userId)) {
    console.warn(
      JSON.stringify({
        msg: "staff_provision_legacy_pk_pending_migration",
        localUserId: keys.userId,
        controlPlaneUserId: keys.controlPlaneUserId,
      }),
    );
    if (input.onLegacyLocalUserId) {
      await input.onLegacyLocalUserId(keys.userId);
    }
  }
  if (input.mode === "update") {
    await input.updateExisting(keys);
    return { satelliteUserId: keys.userId };
  }
  await input.createNew(keys);
  return { satelliteUserId: keys.userId };
}