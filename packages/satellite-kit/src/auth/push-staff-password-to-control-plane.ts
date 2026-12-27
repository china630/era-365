import { prismaStaffUserSubOrControlPlane } from "./prisma-staff-sub-where";
import {
  resolveControlPlaneBearerToken,
  resolveOrchestratorBaseUrl,
} from "../tenancy/resolve-orchestrator-url";
import { syncStaffCredentialToControlPlane } from "./orchestrator-staff-auth";

const ORCH_USER_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type UserRow = {
  id: string;
  controlPlaneUserId?: string | null;
  passwordHash: string;
};

/** After satellite-local password/PIN hash changes, push replace to orchestrator SoR. */
export async function pushStaffPasswordHashToControlPlane(input: {
  prisma: unknown;
  localUser: UserRow;
  label?: string;
}): Promise<void> {
  const hash = input.localUser.passwordHash?.trim();
  if (!hash || hash === "sso:no-password") return;
  const cp =
    input.localUser.controlPlaneUserId?.trim() ||
    (ORCH_USER_UUID_RE.test(input.localUser.id.trim())
      ? input.localUser.id.trim()
      : "");
  if (!cp) {
    const db = input.prisma as {
      user: {
        findFirst(args: {
          where: { AND: Array<Record<string, unknown>> };
        }): Promise<{ controlPlaneUserId?: string | null } | null>;
      };
    };
    const row = await db.user.findFirst({
      where: {
        AND: [prismaStaffUserSubOrControlPlane(input.localUser.id)],
      },
    });
    const linked = row?.controlPlaneUserId?.trim();
    if (linked && ORCH_USER_UUID_RE.test(linked)) {
      await syncStaffCredentialToControlPlane(
        {
          controlPlaneBaseUrl: resolveOrchestratorBaseUrl(),
          serviceToken: resolveControlPlaneBearerToken(),
        },
        {
          userId: linked,
          passwordHash: hash,
          mode: "replace",
          label: input.label,
        },
      );
    }
    return;
  }
  await syncStaffCredentialToControlPlane(
    {
      controlPlaneBaseUrl: resolveOrchestratorBaseUrl(),
      serviceToken: resolveControlPlaneBearerToken(),
    },
    {
      userId: cp,
      passwordHash: hash,
      mode: "replace",
      label: input.label,
    },
  );
}