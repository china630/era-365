import {
  resolveControlPlaneBearerToken,
  resolveOrchestratorBaseUrl,
} from "../tenancy/resolve-orchestrator-url";
import {
  isPromotionToManagerCredentialTier,
  STAFF_CREDENTIAL_CLASS,
  staffCredentialClassForRoleCode,
  type StaffCredentialClass,
} from "./staff-credential-class";
import {
  assertManagerPromotionPlainPassword,
  isComplexStaffPassword,
  MANAGER_PASSWORD_WEAK_MESSAGE,
  STAFF_CREDENTIAL_ERROR_CODE,
  throwStaffCredentialValidationError,
} from "./staff-credential-policy";
import type { OrchestratorStaffAuthClientOptions } from "./orchestrator-staff-auth";

export class StaffCredentialSyncError extends Error {
  readonly status = 502;
  constructor(message: string) {
    super(message);
    this.name = "StaffCredentialSyncError";
  }
}

function clientFromEnv(): OrchestratorStaffAuthClientOptions {
  return {
    controlPlaneBaseUrl: resolveOrchestratorBaseUrl(),
    serviceToken: resolveControlPlaneBearerToken(),
  };
}

export async function upsertOrchestratorStaffAccount(input: {
  organizationId: string;
  login: string;
  plainPassword?: string;
  platformUserId?: string | null;
  phone?: string | null;
  email?: string | null;
  membershipRole?: string;
  staffCredentialClass?: StaffCredentialClass;
  client?: OrchestratorStaffAuthClientOptions;
}): Promise<{ userId: string; sessionVersion: number }> {
  const opts = input.client ?? clientFromEnv();
  const fetchFn = opts.fetchImpl ?? fetch;
  const res = await fetchFn(
    `${opts.controlPlaneBaseUrl.replace(/\/$/, "")}/internal/v1/auth/upsert-satellite-staff`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${opts.serviceToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        organizationId: input.organizationId,
        login: input.login,
        plainPassword: input.plainPassword,
        platformUserId: input.platformUserId ?? undefined,
        phone: input.phone ?? undefined,
        email: input.email ?? undefined,
        membershipRole: input.membershipRole,
        staffCredentialClass: input.staffCredentialClass,
      }),
    },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status === 400) {
      const body = text.trim();
      const code =
        body.includes("Manager promotion requires") ||
        body.includes("MANAGER_PROMOTION_PASSWORD_REQUIRED")
          ? STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PROMOTION_PASSWORD_REQUIRED
          : STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PASSWORD_WEAK;
      throwStaffCredentialValidationError(
        code,
        body || MANAGER_PASSWORD_WEAK_MESSAGE,
      );
    }
    throw new StaffCredentialSyncError(
      text || `upsert-satellite-staff failed (${res.status})`,
    );
  }
  const json = (await res.json()) as { userId?: string; sessionVersion?: number };
  if (!json.userId) {
    throw new StaffCredentialSyncError("upsert-satellite-staff missing userId");
  }
  return { userId: json.userId, sessionVersion: json.sessionVersion ?? 0 };
}

export async function rollbackOrchestratorStaffAccount(
  userId: string,
  client?: OrchestratorStaffAuthClientOptions,
): Promise<void> {
  const opts = client ?? clientFromEnv();
  const fetchFn = opts.fetchImpl ?? fetch;
  const res = await fetchFn(
    `${opts.controlPlaneBaseUrl.replace(/\/$/, "")}/internal/v1/auth/rollback-satellite-staff`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${opts.serviceToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ userId }),
    },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new StaffCredentialSyncError(
      text || `rollback-satellite-staff failed (${res.status})`,
    );
  }
}

export async function setOrchestratorStaffPlainPassword(input: {
  userId: string;
  plainPassword: string;
  staffCredentialClass?: StaffCredentialClass;
  client?: OrchestratorStaffAuthClientOptions;
}): Promise<{ sessionVersion: number }> {
  const opts = input.client ?? clientFromEnv();
  const fetchFn = opts.fetchImpl ?? fetch;
  const res = await fetchFn(
    `${opts.controlPlaneBaseUrl.replace(/\/$/, "")}/internal/v1/auth/set-staff-password`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${opts.serviceToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        userId: input.userId,
        plainPassword: input.plainPassword,
        staffCredentialClass: input.staffCredentialClass,
      }),
    },
  );
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status === 400) {
      const body = text.trim();
      const code =
        body.includes("Manager promotion requires") ||
        body.includes("MANAGER_PROMOTION_PASSWORD_REQUIRED")
          ? STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PROMOTION_PASSWORD_REQUIRED
          : STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PASSWORD_WEAK;
      throwStaffCredentialValidationError(
        code,
        body || MANAGER_PASSWORD_WEAK_MESSAGE,
      );
    }
    throw new StaffCredentialSyncError(
      text || `set-staff-password failed (${res.status})`,
    );
  }
  const json = (await res.json()) as { sessionVersion?: number };
  return { sessionVersion: json.sessionVersion ?? 0 };
}

/** Sync orchestrator credential tier (and optional password) after a satellite role change. */
export async function syncOrchestratorStaffTierOnRoleChange(input: {
  organizationId: string;
  login: string;
  platformUserId: string;
  previousRoleCode: string | null | undefined;
  nextRoleCode: string | null | undefined;
  plainPassword?: string | null;
  client?: OrchestratorStaffAuthClientOptions;
}): Promise<{ sessionVersion?: number }> {
  const prev = (input.previousRoleCode ?? "").trim();
  const next = (input.nextRoleCode ?? "").trim();
  const roleChanged = prev !== next;
  const credentialClass = staffCredentialClassForRoleCode(input.nextRoleCode);
  const plain = input.plainPassword?.trim() ?? "";

  if (isPromotionToManagerCredentialTier(input.previousRoleCode, input.nextRoleCode)) {
    if (plain) {
      assertManagerPromotionPlainPassword(plain);
      const { sessionVersion } = await setOrchestratorStaffPlainPassword({
        userId: input.platformUserId,
        plainPassword: plain,
        staffCredentialClass: credentialClass,
        client: input.client,
      });
      return { sessionVersion };
    }
    const { sessionVersion } = await upsertOrchestratorStaffAccount({
      organizationId: input.organizationId,
      login: input.login,
      platformUserId: input.platformUserId,
      staffCredentialClass: credentialClass,
      client: input.client,
    });
    return { sessionVersion };
  }

  if (plain) {
    if (
      credentialClass === STAFF_CREDENTIAL_CLASS.MANAGER &&
      !isComplexStaffPassword(plain)
    ) {
      throwStaffCredentialValidationError(STAFF_CREDENTIAL_ERROR_CODE.MANAGER_PASSWORD_WEAK);
    }
    const { sessionVersion } = await setOrchestratorStaffPlainPassword({
      userId: input.platformUserId,
      plainPassword: plain,
      staffCredentialClass: credentialClass,
      client: input.client,
    });
    return { sessionVersion };
  }

  if (roleChanged) {
    await upsertOrchestratorStaffAccount({
      organizationId: input.organizationId,
      login: input.login,
      platformUserId: input.platformUserId,
      staffCredentialClass: credentialClass,
      client: input.client,
    });
  }
  return {};
}