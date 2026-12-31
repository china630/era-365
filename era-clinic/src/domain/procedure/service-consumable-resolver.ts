import { departmentFinanceEventsSilenced } from "@era/satellite-kit";
import type { SatelliteTransactionClient } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { resolveProcedureConsumableLines } from "@/domain/master-data/master-data.service";
import {
  parseConsumableDeliverySetting,
  resolveConsumableDeliveryMode,
  type ConsumableUsagePlan,
  type ResolvedConsumableDelivery,
} from "@/domain/procedure/consumable-delivery";

export type ServiceConsumableKind = "PROCEDURE" | "LAB" | "DIAGNOSTIC" | "VISIT";

/**
 * Procedures read ProcedureConsumableLine. Other kinds read ServiceConsumableLine.
 * Empty BOM is an empty list.
 */
export async function resolveServiceConsumableLines(input: {
  serviceKind: ServiceConsumableKind;
  serviceId?: string | null;
  procedureCode?: string;
}): Promise<Array<{ sku: string; qty: number; description?: string; financeProductId?: string; basis: string }>> {
  if (input.serviceKind === "PROCEDURE") {
    const lines = await resolveProcedureConsumableLines({
      procedureTypeId: input.serviceId,
      procedureCode: input.procedureCode,
    });
    return lines.map((line) => ({ ...line, basis: "PER_SERVICE" }));
  }
  const serviceId = input.serviceId?.trim();
  if (!serviceId) return [];
  const rows = await prisma.serviceConsumableLine.findMany({
    where: { serviceKind: input.serviceKind, serviceId },
    orderBy: { sku: "asc" },
  });
  return rows.map((row) => {
    const qty = Number(row.qty) * (1 + Number(row.lossCoefficient));
    return {
      sku: row.sku,
      qty: Math.round(qty * 10000) / 10000,
      description: row.sku,
      basis: row.basis?.trim() || "PER_SERVICE",
      ...(row.financeProductId ? { financeProductId: row.financeProductId } : {}),
    };
  });
}

export async function getConsumableDeliverySetting(): Promise<ReturnType<typeof parseConsumableDeliverySetting>> {
  const organizationId = requestOrganizationId();
  if (!organizationId) return "AUTO";
  const row = await prisma.clinicCutoverPolicy.findUnique({
    where: { organizationId },
    select: { consumableDeliveryMode: true },
  });
  return parseConsumableDeliverySetting(row?.consumableDeliveryMode);
}

export async function setConsumableDeliverySetting(
  mode: ReturnType<typeof parseConsumableDeliverySetting>,
) {
  const organizationId = requestOrganizationId();
  if (!organizationId) throw new Error("organizationId required");
  return prisma.clinicCutoverPolicy.upsert({
    where: { organizationId },
    create: { organizationId, consumableDeliveryMode: mode },
    update: { consumableDeliveryMode: mode },
  });
}

/** AUTO follows the department/standalone split. An explicit mode wins. */
export async function resolveClinicConsumableContext(): Promise<{
  delivery: ResolvedConsumableDelivery;
  department: boolean;
  stockDisabled: boolean;
}> {
  const organizationId = requestOrganizationId();
  if (!organizationId) return { delivery: "DIRECT", department: false, stockDisabled: false };
  const setting = await getConsumableDeliverySetting();
  const department = await departmentFinanceEventsSilenced(organizationId);
  const legacyDelivery = resolveConsumableDeliveryMode(setting, department);
  const { clinicDeliveryFromStockTiming, resolveClinicStockWriteOffTiming } = await import(
    "@/lib/stock-write-off/stock-write-off-timing.service"
  );
  const timing = await resolveClinicStockWriteOffTiming(organizationId);
  const mapped = clinicDeliveryFromStockTiming({
    effective: timing.effective,
    hasOrchestratorPolicy: timing.hasOrchestratorPolicy,
    legacyDelivery,
  });
  return {
    delivery: mapped.delivery,
    department,
    stockDisabled: mapped.stockDisabled,
  };
}

export async function resolveClinicConsumableDelivery(): Promise<ResolvedConsumableDelivery> {
  const ctx = await resolveClinicConsumableContext();
  return ctx.delivery;
}

export async function writeConsumableUsageRows(
  tx: SatelliteTransactionClient | typeof prisma,
  rows: ConsumableUsagePlan[],
) {
  for (const row of rows) {
    await tx.consumableUsage.upsert({
      where: { idempotencyKey: row.idempotencyKey },
      create: {
        organizationId: row.organizationId,
        idempotencyKey: row.idempotencyKey,
        serviceKind: row.serviceKind,
        serviceId: row.serviceId,
        sourceEntityType: row.sourceEntityType,
        sourceEntityId: row.sourceEntityId,
        sku: row.sku,
        qty: row.qty,
        basis: row.basis,
        deliveryMode: row.deliveryMode,
        businessDate: row.businessDate,
        status: "RECORDED",
      },
      update: {},
    });
  }
}
