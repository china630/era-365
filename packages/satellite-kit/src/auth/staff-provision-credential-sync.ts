import type { OrchestratorStaffAuthClientOptions } from "./orchestrator-staff-auth";
import {
  syncOrchestratorStaffTierOnRoleChange,
  upsertOrchestratorStaffAccount,
} from "./provision-orchestrator-staff";
import { StaffPinRequiredError } from "./staff-pin";
import {
  isPromotionToManagerCredentialTier,
  staffCredentialClassForRoleCode,
} from "./staff-credential-class";
import { assertManagerPromotionPlainPassword } from "./staff-credential-policy";

/** Sync CP staff credential tier/password before applying STAFF_PROVISIONED locally. */
export async function applyStaffProvisionOrchestratorCredentialSync(input: {
  organizationId: string;
  login: string;
  nextRoleCode: string;
  mode: "create" | "update";
  /** Orchestrator `User.id` from STAFF_PROVISIONED payload (workforce employment). */
  platformUserId?: string | null;
  existingControlPlaneUserId?: string | null;
  previousRoleCode?: string | null;
  plainPin?: string | null;
  client?: OrchestratorStaffAuthClientOptions;
}): Promise<{ controlPlaneUserId?: string; sessionVersion?: number }> {
  const organizationId = input.organizationId.trim();
  const login = input.login.trim();
  const nextRoleCode = input.nextRoleCode.trim();
  const plainPin = input.plainPin?.trim() ?? "";
  const platformUserId =
    input.platformUserId?.trim() ||
    input.existingControlPlaneUserId?.trim() ||
    "";

  if (input.mode === "update") {
    if (platformUserId) {
      const sync = await syncOrchestratorStaffTierOnRoleChange({
        organizationId,
        login,
        platformUserId,
        previousRoleCode: input.previousRoleCode,
        nextRoleCode,
        plainPassword: plainPin || null,
        client: input.client,
      });
      return {
        controlPlaneUserId: platformUserId,
        sessionVersion: sync.sessionVersion,
      };
    }
    if (plainPin) {
      const cp = await upsertOrchestratorStaffAccount({
        organizationId,
        login,
        plainPassword: plainPin,
        staffCredentialClass: staffCredentialClassForRoleCode(nextRoleCode),
        client: input.client,
      });
      return { controlPlaneUserId: cp.userId, sessionVersion: cp.sessionVersion };
    }
    if (isPromotionToManagerCredentialTier(input.previousRoleCode, nextRoleCode)) {
      assertManagerPromotionPlainPassword(null);
    }
    return {};
  }

  if (platformUserId) {
    if (plainPin) {
      const cp = await upsertOrchestratorStaffAccount({
        organizationId,
        login,
        plainPassword: plainPin,
        staffCredentialClass: staffCredentialClassForRoleCode(nextRoleCode),
        client: input.client,
      });
      return {
        controlPlaneUserId: cp.userId || platformUserId,
        sessionVersion: cp.sessionVersion,
      };
    }
    return { controlPlaneUserId: platformUserId };
  }

  if (!plainPin) {
    throw new StaffPinRequiredError();
  }
  const cp = await upsertOrchestratorStaffAccount({
    organizationId,
    login,
    plainPassword: plainPin,
    staffCredentialClass: staffCredentialClassForRoleCode(nextRoleCode),
    client: input.client,
  });
  return { controlPlaneUserId: cp.userId, sessionVersion: cp.sessionVersion };
}