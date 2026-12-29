import {
  resolveStaffProvisionUserKeys,
  StaffProvisionLegacyLocalUserIdError,
} from "./staff-provision-user-keys";

/** Run STAFF_PROVISIONED local `User` row create/update with orchestrator-aligned primary key. */
export async function applyStaffProvisionLocalUser(input: {
  mode: "create" | "update";
  existingUserId?: string | null;
  controlPlaneUserId: string | undefined | null;
  onLegacyLocalUserId?: (localUserId: string) => Promise<void>;
  updateExisting: (keys: {
    userId: string;
    controlPlaneUserId: string;
  }) => Promise<void>;
  createNew: (keys: { userId: string; controlPlaneUserId: string }) => Promise<void>;
}): Promise<{ satelliteUserId: string }> {
  let keys: { userId: string; controlPlaneUserId: string };
  try {
    keys = resolveStaffProvisionUserKeys({
      mode: input.mode,
      existingUserId: input.existingUserId,
      controlPlaneUserId: input.controlPlaneUserId,
    });
  } catch (err) {
    if (
      err instanceof StaffProvisionLegacyLocalUserIdError &&
      input.mode === "update" &&
      input.onLegacyLocalUserId
    ) {
      await input.onLegacyLocalUserId(err.localUserId);
    }
    throw err;
  }
  if (input.mode === "update") {
    await input.updateExisting(keys);
    return { satelliteUserId: keys.userId };
  }
  await input.createNew(keys);
  return { satelliteUserId: keys.userId };
}