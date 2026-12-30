import type { KitchenDeliveryMode } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { completeClientOp, beginClientOp } from "@/lib/client-op";
import { deliveryModeUsesPrint, deliveryModeUsesScreen } from "@/lib/kitchen-delivery-mode.pure";
import { resolveOutletKitchenDeliveryMode } from "@/lib/kitchen-delivery-mode";
import { routeKitchenPrintJobs } from "@/lib/kitchen-print-routing";
import { buildKitchenTicketPayload } from "@/lib/kitchen-ticket-payload";

export type KitchenFireResult = {
  firedCount: number;
  batchId: string | null;
  deliveryMode: KitchenDeliveryMode;
  printWarnings: string[];
  blocked: boolean;
  code?: string;
};

const TICKET_INCLUDE = {
  outlet: true,
  table: { include: { hall: true } },
  lines: {
    include: {
      menuItem: { select: { station: true, categoryId: true, name: true } },
      modifiers: true,
    },
  },
} as const;

function nowOrPast(scheduled: Date | null, at: Date) {
  if (!scheduled) return true;
  return scheduled.getTime() <= at.getTime();
}

export async function executeKitchenFire(input: {
  organizationId: string;
  ticketId: string;
  courseNumber?: number;
  fireAt?: Date;
  idempotencyKey?: string;
  deviceId?: string | null;
  source: "web" | "desktop";
}): Promise<KitchenFireResult> {
  const at = input.fireAt ?? new Date();
  const idem = input.idempotencyKey?.trim();
  const endpoint = `kitchen.fire.${input.source}`;

  if (idem) {
    const begun = await beginClientOp<KitchenFireResult>(input.organizationId, idem, endpoint);
    if (begun.duplicate) return begun.response;
  }

  const ticket = await prisma.ticket.findFirst({
    where: { id: input.ticketId, organizationId: input.organizationId },
    include: TICKET_INCLUDE,
  });
  if (!ticket || !["OPEN", "HELD"].includes(ticket.status)) {
    const fail: KitchenFireResult = {
      firedCount: 0,
      batchId: null,
      deliveryMode: "UNSET",
      printWarnings: [],
      blocked: true,
      code: "TICKET_NOT_OPEN",
    };
    if (idem) await completeClientOp(input.organizationId, idem, endpoint, fail);
    return fail;
  }

  const deliveryMode = await resolveOutletKitchenDeliveryMode({
    organizationId: input.organizationId,
    outletId: ticket.outletId,
    capTill: ticket.outlet.capTill,
    stored: ticket.outlet.kitchenDeliveryMode,
  });

  if (deliveryMode === "UNSET") {
    const fail: KitchenFireResult = {
      firedCount: 0,
      batchId: null,
      deliveryMode,
      printWarnings: ["kitchen_delivery_unset"],
      blocked: true,
      code: "KITCHEN_DELIVERY_UNSET",
    };
    if (idem) await completeClientOp(input.organizationId, idem, endpoint, fail);
    return fail;
  }

  const course = input.courseNumber && input.courseNumber > 0 ? input.courseNumber : null;
  const candidateLines = ticket.lines.filter(
    (line) =>
      line.kitchenStatus === "NEW" &&
      (course == null || line.courseNumber === course) &&
      nowOrPast(line.scheduledFireAt, at),
  );

  if (candidateLines.length === 0) {
    const empty: KitchenFireResult = {
      firedCount: 0,
      batchId: null,
      deliveryMode,
      printWarnings: [],
      blocked: false,
    };
    if (idem) await completeClientOp(input.organizationId, idem, endpoint, empty);
    return empty;
  }

  const { routes, missingPrinter } = await routeKitchenPrintJobs({
    organizationId: input.organizationId,
    outletId: ticket.outletId,
    ticketId: ticket.id,
    tableId: ticket.tableId,
    hallId: ticket.table?.hallId ?? null,
    deviceId: input.deviceId ?? ticket.deviceId,
    lines: candidateLines,
  });

  if (deliveryMode === "PRINT" && (missingPrinter || routes.length === 0)) {
    const fail: KitchenFireResult = {
      firedCount: 0,
      batchId: null,
      deliveryMode,
      printWarnings: ["kitchen_printer_missing"],
      blocked: true,
      code: "KITCHEN_PRINTER_REQUIRED",
    };
    if (idem) await completeClientOp(input.organizationId, idem, endpoint, fail);
    return fail;
  }

  const printWarnings: string[] = [];
  if (deliveryMode === "BOTH" && missingPrinter) {
    printWarnings.push("kitchen_printer_partial");
  }

  const result = await prisma.$transaction(async (tx) => {
    const batch = await tx.kitchenFireBatch.create({
      data: {
        organizationId: input.organizationId,
        ticketId: ticket.id,
        courseNumber: course,
        deliveryMode,
        idempotencyKey: idem || null,
      },
    });

    await tx.ticketLine.updateMany({
      where: { id: { in: candidateLines.map((l) => l.id) } },
      data: {
        kitchenStatus: "FIRED",
        firedAt: at,
        kitchenFireBatchId: batch.id,
      },
    });

    if (deliveryModeUsesPrint(deliveryMode)) {
      for (const route of routes) {
        const routedLines = candidateLines.filter((l) => route.lineIds.includes(l.id));
        const hasRelay = Boolean(route.fnbPrinterId && route.relayDeviceId);
        await tx.printJob.create({
          data: {
            organizationId: input.organizationId,
            ticketId: ticket.id,
            type: route.documentType,
            status: hasRelay ? "QUEUED" : "FAILED",
            fnbPrinterId: route.fnbPrinterId,
            relayDeviceId: hasRelay ? route.relayDeviceId : null,
            relayStatus: hasRelay ? "PENDING" : null,
            lastError: hasRelay ? null : "Printer relay not configured",
            clientOpId: idem ? `${idem}:${route.documentType}:${route.fnbPrinterId}` : null,
            clientPrintJobId: idem ? `${idem}:${route.documentType}:${route.fnbPrinterId}` : null,
            payload: buildKitchenTicketPayload({
              batchId: batch.id,
              deliveryMode,
              source: input.source,
              ticket,
              lines: routedLines,
              copy: false,
            }),
          },
        });
      }
      if (routes.length === 0 && deliveryMode === "BOTH") {
        await tx.printJob.create({
          data: {
            organizationId: input.organizationId,
            ticketId: ticket.id,
            type: "KITCHEN_TICKET",
            status: "FAILED",
            lastError: "Printer not configured",
            payload: { batchId: batch.id, lines: candidateLines.map((l) => l.id) },
          },
        });
      }
    }

    return batch;
  });

  const ok: KitchenFireResult = {
    firedCount: candidateLines.length,
    batchId: result.id,
    deliveryMode,
    printWarnings,
    blocked: false,
  };
  if (idem) await completeClientOp(input.organizationId, idem, endpoint, ok);
  return ok;
}

export { desktopUsesServerKitchenFire } from "@/lib/kitchen-fire.pure";
export { deliveryModeUsesScreen };