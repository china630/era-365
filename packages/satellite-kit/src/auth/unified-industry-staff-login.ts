import type { VerifyStaffCredentialsResponse } from "@era/contracts";
import {
  resolveControlPlaneBearerToken,
  resolveOrchestratorBaseUrl,
} from "../tenancy/resolve-orchestrator-url";
import { enterSatelliteTenant } from "../tenancy/satellite-tenant-context";
import type { SatelliteUserRecord } from "./login-user";
import { openStaffLogin, type OpenedStaffLogin } from "./industry-staff-login";
import {
  verifyStaffCredentialsWithOrchestrator,
  type OrchestratorStaffAuthClientOptions,
} from "./orchestrator-staff-auth";
import type { KitHeaderSource } from "../http/kit-call";
import { prismaStaffUserSubOrControlPlane } from "./prisma-staff-sub-where";

export type UnifiedStaffUserRow = SatelliteUserRecord & {
  sessionVersion?: number | null;
  controlPlaneUserId?: string | null;
};

type UserDb = {
  user: {
    findFirst(args: {
      where: {
        organizationId: string;
        id?: string;
        OR?: Array<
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
  | { ok: false; status: 400 | 401 | 429 | 503; error: string; code?: string };

export function orchestratorStaffAuthClientFromEnv(): OrchestratorStaffAuthClientOptions {
  const controlPlaneBaseUrl = resolveOrchestratorBaseUrl();
  const serviceToken = resolveControlPlaneBearerToken();
  return { controlPlaneBaseUrl, serviceToken };
}

/** True when local row is active and linked to orchestrator JWT `sub` (PK or transitional `controlPlaneUserId`). */
export function staffUserMatchesOrchestratorSessionSub(
  user: UnifiedStaffUserRow | null | undefined,
  orchestratorUserId: string,
): boolean {
  if (!user || user.status !== "ACTIVE") return false;
  const orchId = orchestratorUserId.trim();
  return user.id === orchId || user.controlPlaneUserId === orchId;
}

async function loadStaffForOrchestratorUser(
  prisma: unknown,
  organizationId: string,
  orchestratorUserId: string,
): Promise<UnifiedStaffUserRow | null> {
  const db = prisma as UserDb;
  const row = await db.user.findFirst({
    where: {
      organizationId,
      ...prismaStaffUserSubOrControlPlane(orchestratorUserId),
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

  let verified: VerifyStaffCredentialsResponse;
  try {
    verified = await verifyStaffCredentialsWithOrchestrator(client, {
      identifier: opened.login.trim(),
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
  );

  if (!staffUserMatchesOrchestratorSessionSub(user, verified.userId) || !user) {
    return { ok: false, status: 401, error: "Invalid credentials" };
  }

  let activeUser = user;
  if ((activeUser.sessionVersion ?? 0) !== verified.sessionVersion) {
    const db = input.prisma as UserDb;
    activeUser = (await db.user.update({
      where: { id: activeUser.id },
      data: { sessionVersion: verified.sessionVersion },
      include: { role: true },
    })) as UnifiedStaffUserRow;
  }

  return {
    ok: true,
    user: activeUser,
    organizationId: opened.organizationId,
    orchestratorUserId: verified.userId,
    sessionVersion: verified.sessionVersion,
    verified,
  };
}