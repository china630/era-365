import { HttpException } from "@nestjs/common";
import {
  resolveSatelliteOrganizationId,
  satelliteRuntimeConfig,
} from "@era/satellite-kit";

export function resolveProcedureValidateOrganizationId(
  bodyOrg: string | undefined,
  headerOrg: string | null,
): string {
  const explicit = bodyOrg?.trim() || headerOrg?.trim();
  if (explicit) return explicit;
  const shared = satelliteRuntimeConfig().deploymentTopology === "SHARED";
  if (shared) {
    throw new HttpException({ error: "organizationId required in SHARED mode" }, 400);
  }
  const resolved = resolveSatelliteOrganizationId({ allowFallback: true });
  const organizationId = resolved.organizationId?.trim();
  if (!organizationId) {
    throw new HttpException({ error: "organizationId unavailable" }, 503);
  }
  return organizationId;
}