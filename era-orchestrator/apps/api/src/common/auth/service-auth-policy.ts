import { CONTROL_PLANE_SERVICE_TOKEN_ENV_KEYS } from "../utils/internal-service-token.util";

/**
 * Named token policies for @ServiceAuth. Document deviations in unified-auth ADR.
 */
export type ServiceAuthPolicy =
  | "satelliteEventOnly"
  | "financeControlPlane"
  | "controlPlaneOrSatellite"
  | "orchestratorInternalOrControlPlane"
  | "licensingSeatCheck"
  | "siteConfigInternalRead"
  | "financeControlPlaneHeader";

export function envKeysForServiceAuthPolicy(
  policy: ServiceAuthPolicy,
): readonly string[] {
  switch (policy) {
    case "satelliteEventOnly":
      return ["SATELLITE_EVENT_SERVICE_TOKEN"];
    case "financeControlPlane":
    case "financeControlPlaneHeader":
      return ["CONTROL_PLANE_SERVICE_TOKEN", "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN"];
    case "controlPlaneOrSatellite":
      return CONTROL_PLANE_SERVICE_TOKEN_ENV_KEYS;
    case "orchestratorInternalOrControlPlane":
      return ["ORCHESTRATOR_INTERNAL_SERVICE_TOKEN", "CONTROL_PLANE_SERVICE_TOKEN"];
    case "licensingSeatCheck":
      return ["ORCHESTRATOR_INTERNAL_SERVICE_TOKEN", "SATELLITE_EVENT_SERVICE_TOKEN"];
    case "siteConfigInternalRead":
      return ["SATELLITE_EVENT_SERVICE_TOKEN", "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN"];
    default:
      return policy satisfies never;
  }
}