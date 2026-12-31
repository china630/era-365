import { SATELLITE_CLINIC_CONSUMABLE_USED } from "@era/contracts";
import type { SatelliteTransactionClient } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { dispatchSatelliteEvent } from "@/lib/dispatch-satellite-event";
import type { ConsumableUsagePlan, ResolvedConsumableDelivery } from "@/domain/procedure/consumable-delivery";
import { departmentBusinessDate } from "@/domain/procedure/consumable-outbox-policy";
import {
  planKeyedConsumableOutbox,
  writeProcedureOutboxRows,
  flushConsumptionOutbox,
} from "@/domain/procedure/procedure-consumption-outbox";
import {
  resolveClinicConsumableContext,
  writeConsumableUsageRows,
} from "@/domain/procedure/service-consumable-resolver";
import type { PlannedConsumableLine, ResolvedBomLine } from "@/domain/procedure/service-consumable-basis";

type Tx = SatelliteTransactionClient;

export async function bomLinesByService(
  serviceKind: "LAB" | "DIAGNOSTIC" | "VISIT",
  serviceIds: string[],
): Promise<Map<string, ResolvedBomLine[]>> {
  const map = new Map<string, ResolvedBomLine[]>();
  const ids = [...new Set(serviceIds.map((id) => id.trim()).filter(Boolean))];
  if (ids.length === 0) return map;
  const rows = await prisma.serviceConsumableLine.findMany({
    where: { serviceKind, serviceId: { in: ids } },
    orderBy: { sku: "asc" },
  });
  for (const row of rows) {
    const qty = Math.round(Number(row.qty) * (1 + Number(row.lossCoefficient)) * 10000) / 10000;
    const list = map.get(row.serviceId) ?? [];
    list.push({
      serviceId: row.serviceId,
      sku: row.sku,
      qty,
      basis: row.basis,
    });
    map.set(row.serviceId, list);
  }
  return map;
}

function usageFromPlan(input: {
  organizationId: string;
  serviceKind: string;
  sourceEntityType: string;
  sourceEntityId: string;
  delivery: ResolvedConsumableDelivery;
  businessDate: string | null;
  line: PlannedConsumableLine;
}): ConsumableUsagePlan {
  return {
    organizationId: input.organizationId,
    idempotencyKey: input.line.idempotencyKey,
    serviceKind: input.serviceKind,
    serviceId: input.line.serviceId,
    sourceEntityType: input.sourceEntityType,
    sourceEntityId: input.sourceEntityId,
    sku: input.line.sku,
    qty: input.line.qty,
    basis: input.line.basis,
    deliveryMode: input.delivery,
    businessDate: input.businessDate,
  };
}

/**
 * Journal plus the resolved delivery. Caller already committed the clinical fact
 * in the same transaction when `tx` is that transaction.
 * Flush and the stock event run after the caller commits.
 */
export async function stageServiceConsumables(
  tx: Tx,
  input: {
    serviceKind: "LAB" | "DIAGNOSTIC" | "VISIT";
    sourceEntityType: string;
    sourceEntityId: string;
    lines: PlannedConsumableLine[];
  },
): Promise<{ delivery: ResolvedConsumableDelivery; department: boolean; lines: PlannedConsumableLine[] }> {
  const organizationId = requestOrganizationId();
  if (!organizationId || input.lines.length === 0) {
    return { delivery: "DIRECT", department: false, lines: [] };
  }
  const ctx = await resolveClinicConsumableContext();
  if (ctx.stockDisabled) {
    return { delivery: ctx.delivery, department: ctx.department, lines: [] };
  }
  const outbox =
    ctx.delivery === "NIGHT_AUDIT"
      ? await planKeyedConsumableOutbox(
          input.sourceEntityId,
          input.lines.map((line) => ({
            sourceRef: line.idempotencyKey,
            sku: line.sku,
            qty: line.qty,
          })),
          ctx.delivery,
        )
      : [];
  const stamped =
    outbox
      .map((row) => {
        const payload = JSON.parse(row.payloadJson) as { businessDate?: string };
        return departmentBusinessDate(payload.businessDate);
      })
      .find((value) => value != null) ?? null;
  const usage = input.lines.map((line) =>
    usageFromPlan({
      organizationId,
      serviceKind: input.serviceKind,
      sourceEntityType: input.sourceEntityType,
      sourceEntityId: input.sourceEntityId,
      delivery: ctx.delivery,
      businessDate: stamped,
      line,
    }),
  );
  await writeProcedureOutboxRows(tx, outbox);
  await writeConsumableUsageRows(tx, usage);
  return { delivery: ctx.delivery, department: ctx.department, lines: input.lines };
}

export async function writeDiagnosticOrderConsumables(labOrderId: string) {
  try {
    const organizationId = requestOrganizationId();
    if (!organizationId) return;
    const order = await prisma.labOrder.findFirst({
      where: { id: labOrderId, organizationId },
      include: {
        items: {
          include: {
            diagnosticService: { select: { kind: true, menuSurface: true } },
          },
        },
      },
    });
    if (!order) return;
    const { isDiagnosticConsumableService, planDiagnosticCompletionLines } = await import(
      "@/domain/procedure/service-consumable-basis"
    );
    const items = order.items.filter(
      (item) => item.diagnosticServiceId && isDiagnosticConsumableService(item.diagnosticService),
    );
    const bom = await bomLinesByService(
      "DIAGNOSTIC",
      items.map((item) => item.diagnosticServiceId as string),
    );
    const lines = planDiagnosticCompletionLines({
      labOrderId: order.id,
      items: items.map((item) => ({
        itemId: item.id,
        serviceId: item.diagnosticServiceId as string,
      })),
      linesByServiceId: bom,
    });
    if (lines.length === 0) return;
    const stage = await prisma.$transaction((tx) =>
      stageServiceConsumables(tx, {
        serviceKind: "DIAGNOSTIC",
        sourceEntityType: "LAB_ORDER",
        sourceEntityId: order.id,
        lines,
      }),
    );
    await finishServiceConsumableDelivery({
      ...stage,
      serviceKind: "DIAGNOSTIC",
      sourceEntityId: order.id,
      correlationId: `clinic-dx:${order.id}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "diagnostic consumables failed";
    console.warn(`[clinic-consumable] diagnostic write-off failed: ${message}`);
  }
}

export async function writeVisitConsumables(visit: {
  id: string;
  serviceLines: Array<{ id?: string; serviceCode: string }>;
}) {
  try {
    const organizationId = requestOrganizationId();
    if (!organizationId || visit.serviceLines.length === 0) return;
    const codes = [...new Set(visit.serviceLines.map((line) => line.serviceCode.trim()).filter(Boolean))];
    const services = await prisma.diagnosticService.findMany({
      where: {
        organizationId,
        OR: [{ serviceCode: { in: codes } }, { code: { in: codes } }],
      },
      select: { id: true, code: true, serviceCode: true, kind: true, menuSurface: true },
    });
    const { isVisitConsumableService, planVisitCompletionLines } = await import(
      "@/domain/procedure/service-consumable-basis"
    );
    const byCode = new Map<string, { id: string }>();
    for (const service of services) {
      if (!isVisitConsumableService(service)) continue;
      if (service.serviceCode) byCode.set(service.serviceCode, service);
      if (service.code) byCode.set(service.code, service);
    }
    const items = visit.serviceLines
      .map((line) => {
        const service = byCode.get(line.serviceCode.trim());
        return service ? { itemId: line.id ?? line.serviceCode, serviceId: service.id } : null;
      })
      .filter((row): row is { itemId: string; serviceId: string } => row != null);
    const bom = await bomLinesByService(
      "VISIT",
      items.map((item) => item.serviceId),
    );
    const lines = planVisitCompletionLines({ visitId: visit.id, items, linesByServiceId: bom });
    if (lines.length === 0) return;
    const stage = await prisma.$transaction((tx) =>
      stageServiceConsumables(tx, {
        serviceKind: "VISIT",
        sourceEntityType: "VISIT",
        sourceEntityId: visit.id,
        lines,
      }),
    );
    await finishServiceConsumableDelivery({
      ...stage,
      serviceKind: "VISIT",
      sourceEntityId: visit.id,
      correlationId: `clinic-visit:${visit.id}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "visit consumables failed";
    console.warn(`[clinic-consumable] visit write-off failed: ${message}`);
  }
}

export async function finishServiceConsumableDelivery(staged: {
  delivery: ResolvedConsumableDelivery;
  lines: PlannedConsumableLine[];
  serviceKind: "LAB" | "DIAGNOSTIC" | "VISIT";
  sourceEntityId: string;
  correlationId: string;
}) {
  if (staged.lines.length === 0) return;
  if (staged.delivery === "NIGHT_AUDIT") {
    try {
      await flushConsumptionOutbox();
    } catch (err) {
      const message = err instanceof Error ? err.message : "flush failed";
      console.warn(`[clinic-consumable] outbox flush failed: ${message}`);
    }
    return;
  }
  try {
    await dispatchSatelliteEvent({
      type: SATELLITE_CLINIC_CONSUMABLE_USED,
      correlationId: staged.correlationId,
      payload: {
        serviceKind: staged.serviceKind,
        sourceEntityId: staged.sourceEntityId,
        lines: staged.lines.map((line) => ({ sku: line.sku, qty: line.qty })),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "stock event failed";
    console.warn(`[clinic-consumable] direct stock event failed: ${message}`);
  }
}
