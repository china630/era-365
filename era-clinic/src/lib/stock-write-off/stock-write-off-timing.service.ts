import {
  resolveSatelliteStockWriteOffTiming,
  SATELLITE_STOCK_WRITE_OFF_KEYS,
  departmentFinanceEventsSilenced,
} from "@era/satellite-kit";
import type { ResolvedSatelliteStockTiming } from "@era/satellite-kit";
import { requestOrganizationId } from "@/lib/request-organization";
import { getConsumableDeliverySetting } from "@/domain/procedure/service-consumable-resolver";
import {
  resolveConsumableDeliveryMode,
  type ResolvedConsumableDelivery,
} from "@/domain/procedure/consumable-delivery";

async function legacyClinicTiming(organizationId: string): Promise<ResolvedSatelliteStockTiming> {
  const setting = await getConsumableDeliverySetting();
  const department = await departmentFinanceEventsSilenced(organizationId);
  const delivery = resolveConsumableDeliveryMode(setting, department);
  return delivery === "NIGHT_AUDIT" ? "NIGHT_AUDIT" : "IMMEDIATE";
}

export async function resolveClinicStockWriteOffTiming(
  organizationId?: string | null,
): Promise<{
  effective: ResolvedSatelliteStockTiming;
  hasOrchestratorPolicy: boolean;
}> {
  const org = organizationId?.trim() || requestOrganizationId();
  if (!org) {
    return { effective: "IMMEDIATE", hasOrchestratorPolicy: false };
  }
  const department = await departmentFinanceEventsSilenced(org);
  return resolveSatelliteStockWriteOffTiming({
    organizationId: org,
    satelliteKey: SATELLITE_STOCK_WRITE_OFF_KEYS.CLINIC,
    nightAuditAvailable: department,
    legacyWithoutPolicy: () => legacyClinicTiming(org),
  });
}

/** Maps orchestrator timing to clinic consumable delivery after legacy resolution. */
export function clinicDeliveryFromStockTiming(input: {
  effective: ResolvedSatelliteStockTiming;
  hasOrchestratorPolicy: boolean;
  legacyDelivery: ResolvedConsumableDelivery;
}): { delivery: ResolvedConsumableDelivery; stockDisabled: boolean } {
  if (!input.hasOrchestratorPolicy) {
    return { delivery: input.legacyDelivery, stockDisabled: false };
  }
  switch (input.effective) {
    case "NIGHT_AUDIT":
      return { delivery: "NIGHT_AUDIT", stockDisabled: false };
    case "DISABLED":
      return { delivery: input.legacyDelivery, stockDisabled: true };
    case "IMMEDIATE":
    case "LEGACY_PAY":
      return { delivery: "DIRECT", stockDisabled: false };
    default:
      return { delivery: input.legacyDelivery, stockDisabled: false };
  }
}