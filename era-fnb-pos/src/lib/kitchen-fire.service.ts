import type { KitchenDeliveryMode, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { completeClientOp, beginClientOp } from "@/lib/client-op";
import { deliveryModeUsesPrint, deliveryModeUsesScreen } from "@/lib/kitchen-delivery-mode.pure";
import { resolveOutletKitchenDeliveryMode } from "@/lib/kitchen-delivery-mode";
import { routeKitchenPrintJobs } from "@/lib/kitchen-print-routing";
import { buildKitchenTicketPayload } from "@/lib/kitchen-ticket-payload";
import { renderKitchenEscpos } from "@/lib/escpos/render-kitchen";
import { desktopUsesServerKitchenFire } from "@/lib/kitchen-fire.pure";
import { createRelayJobInTx } from "@/lib/print-job-relay.service";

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

function scheduleEligible(scheduled: Date | null, at: Date) {
  if (!scheduled) return true;
  return scheduled.getTime() <= at.getTime();
}

function lineFilter(
  line: { kitchenStatus: string; courseNumber: number; scheduledFireAt: Date | null },
  course: number | null,
  at: Date,
  input: {
    source: "web" | "desktop";
    desktopFireAll?: boolean;
  },
) {
  if (line.kitchenStatus !== "NEW") return false;
  if (!scheduleEligible(line.scheduledFireAt, at)) return false;
  if (course != null) {
    if (line.courseNumber !== course) return false;
  } else if (input.source === "desktop" && input.desktopFireAll) {
    if (line.courseNumber === 0) return false;
  }
  return true;
}

async function fireResultFromBatch(
  organizationId: string,
  batchId: string,
  deliveryMode: KitchenDeliveryMode,
): Promise<KitchenFireResult> {
  const firedCount = await prisma.ticketLine.count({
    where: { organizationId, kitchenFireBatchId: batchId },
  });
  return {
    firedCount,
    batchId,
    deliveryMode,
    printWarnings: [],
    blocked: false,
  };
}

export async function executeKitchenFire(input: {
  organizationId: string;
  ticketId: string;
  courseNumber?: number;
  desktopFireAll?: boolean;
  fireAt?: Date;
  idempotencyKey?: string;
  deviceId?: string | null;
  source: "web" | "desktop";
  serverOwnedKitchenPrint?: boolean;
}): Promise<KitchenFireResult> {
  const at = input.fireAt ?? new Date();
  const idem = input.idempotencyKey?.trim();
  const endpoint = `kitchen.fire.${input.source}`;
  const legacyDesktop =
    input.source === "desktop" && !(input.serverOwnedKitchenPrint ?? false);

  if (idem) {
    const batchHit = await prisma.kitchenFireBatch.findFirst({
      where: { organizationId: input.organizationId, idempotencyKey: idem },
    });
    if (batchHit) {
      return fireResultFromBatch(input.organizationId, batchHit.id, batchHit.deliveryMode);
    }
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

  if (!legacyDesktop && deliveryMode === "UNSET") {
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
  const shouldCreateServerPrint =
    deliveryModeUsesPrint(deliveryMode) && !legacyDesktop;

  const txResult = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT id FROM tickets WHERE id = ${ticket.id} AND organization_id = ${input.organizationId} FOR UPDATE`;

    const freshLines = ticket.lines.filter((line) =>
      lineFilter(line, course, at, {
        source: input.source,
        desktopFireAll: input.desktopFireAll,
      }),
    );

    if (freshLines.length === 0) {
      return { kind: "empty" as const, deliveryMode };
    }

    const { routes, missingPrinter } = await routeKitchenPrintJobs({
      organizationId: input.organizationId,
      outletId: ticket.outletId,
      ticketId: ticket.id,
      tableId: ticket.tableId,
      hallId: ticket.table?.hallId ?? null,
      deviceId: input.deviceId ?? ticket.deviceId,
      lines: freshLines,
    });

    if (!legacyDesktop && deliveryMode === "PRINT" && (missingPrinter || routes.length === 0)) {
      return { kind: "blocked" as const, deliveryMode, code: "KITCHEN_PRINTER_REQUIRED" };
    }

    const batch = await tx.kitchenFireBatch.create({
      data: {
        organizationId: input.organizationId,
        ticketId: ticket.id,
        courseNumber: course,
        deliveryMode,
        idempotencyKey: idem || null,
      },
    });

    const update = await tx.ticketLine.updateMany({
      where: {
        id: { in: freshLines.map((l) => l.id) },
        kitchenStatus: "NEW",
      },
      data: {
        kitchenStatus: "FIRED",
        firedAt: at,
        kitchenFireBatchId: batch.id,
      },
    });

    if (update.count === 0) {
      return { kind: "empty" as const, deliveryMode };
    }

    const printers = shouldCreateServerPrint
      ? await tx.fnbPrinter.findMany({
          where: { organizationId: input.organizationId, outletId: ticket.outletId },
        })
      : [];

    type FnbPrinterRow = (typeof printers)[number];

    if (shouldCreateServerPrint) {
      const routedIds = new Set(routes.flatMap((r) => r.lineIds));
      for (const route of routes) {
        const routedLines = freshLines.filter((l) => route.lineIds.includes(l.id));
        const printer: FnbPrinterRow | undefined = printers.find(
          (p: FnbPrinterRow) => p.id === route.fnbPrinterId,
        );
        const station = routedLines[0]?.menuItem?.station ?? "MAIN";
        const bytes = renderKitchenEscpos({
          tableCode: ticket.table?.code ?? null,
          waiter: ticket.waiterLabel,
          guests: ticket.covers,
          station,
          course: course ?? 0,
          void: false,
          reprint: false,
          copy: false,
          lines: routedLines,
          widthMm: printer?.widthMm ?? 80,
          codePage: printer?.codePage ?? "CP857",
        });
        const meta = buildKitchenTicketPayload({
          batchId: batch.id,
          deliveryMode,
          source: input.source,
          ticket,
          lines: routedLines,
          copy: false,
        });
        await createRelayJobInTx(tx as unknown as import("@prisma/client").Prisma.TransactionClient, {
          organizationId: input.organizationId,
          ticketId: ticket.id,
          type: route.documentType,
          meta,
          payloadB64: bytes.toString("base64"),
          printerId: route.fnbPrinterId,
          fnbPrinterId: route.fnbPrinterId,
          relayDeviceId: route.relayDeviceId,
          clientOpId: idem ? `${idem}:${route.documentType}:${route.fnbPrinterId}` : null,
        });
      }
      const unrouted = freshLines.filter((l) => !routedIds.has(l.id));
      if (unrouted.length > 0 && (deliveryMode === "BOTH" || deliveryMode === "PRINT")) {
        await tx.printJob.create({
          data: {
            organizationId: input.organizationId,
            ticketId: ticket.id,
            type: "KITCHEN_TICKET",
            status: "FAILED",
            lastError: "Printer not configured",
            payload: {
              batchId: batch.id,
              lineIds: unrouted.map((l) => l.id),
            } as Prisma.InputJsonValue,
          },
        });
      }
    }

    return {
      kind: "ok" as const,
      batch,
      deliveryMode,
      firedCount: update.count,
      missingPrinter,
    };
  });

  if (txResult.kind === "blocked") {
    const fail: KitchenFireResult = {
      firedCount: 0,
      batchId: null,
      deliveryMode: txResult.deliveryMode,
      printWarnings: ["kitchen_printer_missing"],
      blocked: true,
      code: txResult.code,
    };
    if (idem) await completeClientOp(input.organizationId, idem, endpoint, fail);
    return fail;
  }

  if (txResult.kind === "empty") {
    const empty: KitchenFireResult = {
      firedCount: 0,
      batchId: null,
      deliveryMode: txResult.deliveryMode,
      printWarnings: [],
      blocked: false,
    };
    if (idem) await completeClientOp(input.organizationId, idem, endpoint, empty);
    return empty;
  }

  const printWarnings: string[] = [];
  if (txResult.missingPrinter && txResult.deliveryMode === "BOTH") {
    printWarnings.push("kitchen_printer_partial");
  }

  const ok: KitchenFireResult = {
    firedCount: txResult.firedCount,
    batchId: txResult.batch.id,
    deliveryMode: txResult.deliveryMode,
    printWarnings,
    blocked: false,
  };
  if (idem) await completeClientOp(input.organizationId, idem, endpoint, ok);
  return ok;
}

export { desktopUsesServerKitchenFire, deliveryModeUsesScreen };