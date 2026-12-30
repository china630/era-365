import { HttpException } from "@nestjs/common";
import {
  resolveSatelliteOrganizationId,
  satelliteRuntimeConfig,
} from "@era/satellite-kit";

/** Resolve org for public booking routes (fail closed in SHARED without explicit id). */
export function resolvePublicBookingOrganizationId(explicit?: string | null): string {
  const trimmed = explicit?.trim();
  if (trimmed && trimmed !== "demo-org") return trimmed;

  const shared = satelliteRuntimeConfig().deploymentTopology === "SHARED";
  if (shared) {
    throw new HttpException(
      { error: "organizationId required for public booking in SHARED mode", code: "ORG_REQUIRED" },
      400,
    );
  }

  const resolved = resolveSatelliteOrganizationId({ allowFallback: true });
  const organizationId = resolved.organizationId?.trim();
  if (!organizationId || organizationId === "demo-org") {
    throw new HttpException(
      { error: "organizationId unavailable for public booking", code: "ORG_UNAVAILABLE" },
      503,
    );
  }
  return organizationId;
}