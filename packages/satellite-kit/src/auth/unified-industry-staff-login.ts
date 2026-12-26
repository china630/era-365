import type { VerifyStaffCredentialsResponse } from "@era/contracts";
import {
  resolveControlPlaneBearerToken,
  resolveOrchestratorBaseUrl,
} from "../tenancy/resolve-orchestrator-url";
import { enterSatelliteTenant } from "../tenancy/satellite-tenant-context";
import {
  findUserByCredential,
  type SatelliteUserRecord,
} from "./login-user";
import { openStaffLogin, type OpenedStaffLogin } from "./industry-staff-login";
import {
  verifyStaffCredentialsWithOrchestrator,
  type OrchestratorStaffAuthClientOptions,
} from "./orchestrator-staff-auth";
import type { KitHeaderSource } from "../http/kit-call";

export type UnifiedStaffUserRow = SatelliteUserRecord & {
  sessionVersion?: number | null;
  controlPlaneUserId?: string | null;
};

type UserDb = {
  user: {
    findFirst(args: {
      where: {
        organizationId: string;
        OR: Array<
          | { controlPlaneUserId: string }
          | { id: string }
          | { email: string }
        >;
      };
      include: { role: true };
    }): Promise<unknown>;
    update(args: {
      where: { id: string };
      data: { sessionVersion?: number; controlPlaneUserId?: string };
      include: { role: true };
    }): Promise<unknown>;
  };
};

export type UnifiedIndustryStaffLoginResult =
  | {
      ok: true;
      user: UnifiedStaffUserRow;
      organizationId: string;
      orchestratorUserId: string;
      sessionVersion: number;
      verified: VerifyStaffCredentialsResponse;
    }
  | { ok: false; status: 400 | 401 | 429 | 503; error: string };

export function orchestratorStaffAuthClientFromEnv(): OrchestratorStaffAuthClientOptions {
  const controlPlaneBaseUrl = resolveOrchestratorBaseUrl();
  const serviceToken = resolveControlPlaneBearerToken();
  return { controlPlaneBaseUrl, serviceToken };
}

async function loadStaffForOrchestratorUser(
  prisma: unknown,
  organizationId: string,
  orchestratorUserId: string,
  email: string,
): Promise<UnifiedStaffUserRow | null> {
  const db = prisma as UserDb;
  const row = await db.user.findFirst({
    where: {
      organizationId,
      OR: [
        { controlPlaneUserId: orchestratorUserId },
        { id: orchestratorUserId },
        { email: email.toLowerCase() },
      ],
    },
    include: { role: true },
  });
  return (row ?? null) as UnifiedStaffUserRow | null;
}

/**
 * Industry staff login: Orchestrator password SoR + local ops profile row.
 * Does not check local passwordHash (unified-auth ADR §1).
 */
export async function authenticateUnifiedIndustryStaffLogin(input: {
  request?: Request;
  headers?: KitHeaderSource;
  body?: unknown;
  prisma: unknown;
  isShared: boolean;
  satelliteKey?: string;
  client?: OrchestratorStaffAuthClientOptions;
}): Promise<UnifiedIndustryStaffLoginResult> {
  const opened: OpenedStaffLogin = await openStaffLogin(input);
  if (!opened.ok) return opened;

  const client = input.client ?? orchestratorStaffAuthClientFromEnv();
  let emailForOrch = opened.login.trim().toLowerCase();
  if (!emailForOrch.includes("@")) {
    enterSatelliteTenant({ organizationId: opened.organizationId });
    const byLogin = await findUserByCredential(
      input.prisma,
      opened.login,
      opened.organizationId,
    );
    const localEmail = byLogin?.email?.trim().toLowerCase();
    if (!localEmail?.includes("@")) {
      return { ok: false, status: 401, error: "Invalid credentials" };
    }
    emailForOrch = localEmail;
  }

  let verified: VerifyStaffCredentialsResponse;
  try {
    verified = await verifyStaffCredentialsWithOrchestrator(client, {
      email: emailForOrch,
      password: opened.password,
      organizationId: opened.organizationId,
    });
  } catch {
    return { ok: false, status: 401, error: "Invalid credentials" };
  }

  if (
    verified.active.organizationId &&
    verified.active.organizationId !== opened.organizationId
  ) {
    return { ok: false, status: 401, error: "Invalid credentials" };
  }

  enterSatelliteTenant({ organizationId: opened.organizationId });
  let user = await loadStaffForOrchestratorUser(
    input.prisma,
    opened.organizationId,
    verified.userId,
    verified.email,
  );

  if (!user) {
    user = (await findUserByCredential(
      input.prisma,
      verified.email,
      opened.organizationId,
    )) as UnifiedStaffUserRow | null;
  }

  if (!user || user.status !== "ACTIVE") {
    return { ok: false, status: 401, error: "Invalid credentials" };
  }

  if (
    user.controlPlaneUserId &&
    user.controlPlaneUserId !== verified.userId &&
    user.id !== verified.userId
  ) {
    return { ok: false, status: 401, error: "Invalid credentials" };
  }

  if (user.id !== verified.userId) {
    if (
      user.controlPlaneUserId &&
      user.controlPlaneUserId !== verified.userId
    ) {
      return { ok: false, status: 401, error: "Invalid credentials" };
    }
    const db = input.prisma as UserDb;
    user = (await db.user.update({
      where: { id: user.id },
      data: {
        controlPlaneUserId: verified.userId,
        sessionVersion: verified.sessionVersion,
      },
      include: { role: true },
    })) as UnifiedStaffUserRow;
  } else if ((user.sessionVersion ?? 0) !== verified.sessionVersion) {
    const db = input.prisma as UserDb;
    user = (await db.user.update({
      where: { id: user.id },
      data: { sessionVersion: verified.sessionVersion },
      include: { role: true },
    })) as UnifiedStaffUserRow;
  }

  return {
    ok: true,
    user,
    organizationId: opened.organizationId,
    orchestratorUserId: verified.userId,
    sessionVersion: verified.sessionVersion,
    verified,
  };
}