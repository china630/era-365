import { recordSatelliteAudit } from "@era/satellite-kit";
import { hasClinicPermissionBypass, type ClinicAdminSession } from "@/lib/auth/clinic-admin-access";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { permissionsForUser } from "@/lib/auth/clinic-permission.service";
import { MIN_CONTRAINDICATION_OVERRIDE_REASON } from "@/domain/sanatorium/package-assign-limits";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";

/**
 * One reason for the whole save. Each contraindicated line gets its own audit
 * row with that reason, the procedure, and the matched contraindication ids.
 * `sessionBypass` is set by the controller from the authenticated session
 * (org owner / platform super-admin). It is not a client field.
 */
export type ContraindicationOverride = {
  reason: string;
  actorUserId: string;
  sessionBypass: boolean;
  /** Commit writes the rows once. The inner assign must not write them again. */
  audit?: "write" | "skip";
};

export type ContraindicationHit = {
  procedureCode: string;
  procedureName: string;
  bodyParts: string[];
  contraindicationIds: string[];
};

export function contraindicationOverrideFromSession(
  session: { sub: string } & ClinicAdminSession,
  raw: { reason: string } | null | undefined,
): ContraindicationOverride | undefined {
  if (!raw) return undefined;
  return {
    reason: raw.reason,
    actorUserId: session.sub,
    sessionBypass: hasClinicPermissionBypass(session),
  };
}

export function trimmedOverrideReason(reason: string): string {
  return reason.trim().replace(/\s+/g, " ");
}

export function overrideReasonTooShort(reason: string): boolean {
  return trimmedOverrideReason(reason).length < MIN_CONTRAINDICATION_OVERRIDE_REASON;
}

export async function actorMayOverrideContraindication(
  override: ContraindicationOverride,
): Promise<boolean> {
  if (override.sessionBypass) return true;
  const userId = override.actorUserId.trim();
  if (!userId) return false;
  const perms = await permissionsForUser(userId);
  return perms.includes(CLINIC_PERMISSION.API_CONTRAINDICATION_OVERRIDE);
}

/** Audit rows share the episode transaction: a later failure removes them. */
export async function writeContraindicationOverrideAudit(
  episodeId: string,
  override: ContraindicationOverride,
  hits: ContraindicationHit[],
): Promise<void> {
  if (hits.length === 0 || override.audit === "skip") return;
  const episode = await prisma.clinicalEpisode.findUnique({
    where: { id: episodeId },
    select: { patientRefId: true, organizationId: true },
  });
  if (!episode) return;
  const reason = trimmedOverrideReason(override.reason);
  const organizationId = episode.organizationId || requestOrganizationId();
  for (const hit of hits) {
    await recordSatelliteAudit(
      async (row) => {
        await prisma.satelliteAuditLog.create({
          data: { ...row, organizationId },
        });
      },
      {
        userId: override.actorUserId.trim(),
        entityType: "ClinicalEpisode",
        entityId: episodeId,
        action: "CONTRAINDICATION_OVERRIDE",
        changes: {
          patientRefId: episode.patientRefId,
          procedureCode: hit.procedureCode,
          procedureName: hit.procedureName,
          bodyParts: hit.bodyParts,
          contraindicationIds: hit.contraindicationIds,
          reason,
        },
      },
    );
  }
}
