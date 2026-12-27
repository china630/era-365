import { prismaStaffUserSubOrControlPlane } from "./prisma-staff-sub-where";
import {
  resolveControlPlaneBearerToken,
  resolveOrchestratorBaseUrl,
} from "../tenancy/resolve-orchestrator-url";
import {
  resolveOrchestratorStaffUserIdByEmail,
  syncStaffCredentialToControlPlane,
} from "./orchestrator-staff-auth";
import { buildStaffSyntheticEmail } from "./staff-synthetic-email";

const ORCH_USER_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class StaffCredentialSyncError extends Error {
  readonly status = 502;
  constructor(message: string) {
    super(message);
    this.name = "StaffCredentialSyncError";
  }
}

type UserRow = {
  id: string;
  controlPlaneUserId?: string | null;
  passwordHash: string;
  login?: string | null;
  email?: string | null;
  organizationId?: string | null;
};

type UserDb = {
  user: {
    findFirst(args: {
      where: { AND: Array<Record<string, unknown>> };
    }): Promise<UserRow | null>;
    update(args: {
      where: { id: string };
      data: { controlPlaneUserId: string };
    }): Promise<unknown>;
  };
};

async function resolveControlPlaneUserId(
  prisma: unknown,
  localUser: UserRow,
): Promise<string> {
  const direct =
    localUser.controlPlaneUserId?.trim() ||
    (ORCH_USER_UUID_RE.test(localUser.id.trim()) ? localUser.id.trim() : "");
  if (direct && ORCH_USER_UUID_RE.test(direct)) return direct;

  const db = prisma as UserDb;
  const row = await db.user.findFirst({
    where: {
      AND: [prismaStaffUserSubOrControlPlane(localUser.id)],
    },
  });
  const linked = row?.controlPlaneUserId?.trim();
  if (linked && ORCH_USER_UUID_RE.test(linked)) return linked;

  const client = {
    controlPlaneBaseUrl: resolveOrchestratorBaseUrl(),
    serviceToken: resolveControlPlaneBearerToken(),
  };
  const emailRaw = localUser.email?.trim().toLowerCase() ?? "";
  const emailsToTry: string[] = [];
  if (emailRaw.includes("@")) emailsToTry.push(emailRaw);
  const login = localUser.login?.trim();
  const orgId = localUser.organizationId?.trim() || row?.organizationId?.trim();
  if (login && orgId) {
    emailsToTry.push(buildStaffSyntheticEmail({ login, organizationId: orgId }));
  }

  for (const email of emailsToTry) {
    try {
      const resolved = await resolveOrchestratorStaffUserIdByEmail(client, email);
      if (resolved.userId && ORCH_USER_UUID_RE.test(resolved.userId)) {
        const localId = row?.id ?? localUser.id;
        if (row && !row.controlPlaneUserId?.trim()) {
          await db.user.update({
            where: { id: localId },
            data: { controlPlaneUserId: resolved.userId },
          });
        }
        return resolved.userId;
      }
    } catch {
      /* try next email */
    }
  }

  throw new StaffCredentialSyncError(
    "Staff user is not linked to the orchestrator control plane; run workforce provision or staff migration first",
  );
}

/** After provision/admin path persisted a local password, push to orchestrator (throws if unlinkable). */
export async function pushSatelliteStaffPasswordAfterPersist(input: {
  prisma: unknown;
  userId: string;
  satelliteKey: string;
  reason: string;
}): Promise<void> {
  const db = input.prisma as UserDb & {
    user: UserDb["user"] & {
      findUnique(args: {
        where: { id: string };
      }): Promise<UserRow | null>;
    };
  };
  const row = await db.user.findUnique({ where: { id: input.userId } });
  if (!row?.passwordHash?.trim() || row.passwordHash === "sso:no-password") return;
  await pushStaffPasswordHashToControlPlane({
    prisma: input.prisma,
    localUser: row,
    label: `satellite:${input.satelliteKey}:${input.reason}`,
  });
}

/** After satellite-local password/PIN hash changes, push replace to orchestrator SoR. */
export async function pushStaffPasswordHashToControlPlane(input: {
  prisma: unknown;
  localUser: UserRow;
  label?: string;
}): Promise<void> {
  const hash = input.localUser.passwordHash?.trim();
  if (!hash || hash === "sso:no-password") return;

  let cpUserId: string;
  try {
    cpUserId = await resolveControlPlaneUserId(input.prisma, input.localUser);
  } catch (err) {
    if (err instanceof StaffCredentialSyncError) throw err;
    throw new StaffCredentialSyncError(
      err instanceof Error ? err.message : "Could not resolve control plane user",
    );
  }

  try {
    await syncStaffCredentialToControlPlane(
      {
        controlPlaneBaseUrl: resolveOrchestratorBaseUrl(),
        serviceToken: resolveControlPlaneBearerToken(),
      },
      {
        userId: cpUserId,
        passwordHash: hash,
        mode: "replace",
        label: input.label,
      },
    );
  } catch (err) {
    throw new StaffCredentialSyncError(
      err instanceof Error ? err.message : "sync-staff-credential failed",
    );
  }
}