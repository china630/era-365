import { prisma } from "@/lib/prisma";
import { renderKitchenEscpos } from "@/lib/escpos/render-kitchen";
import { routeKitchenPrintJobs } from "@/lib/kitchen-print-routing";
import { deliveryModeUsesPrint } from "@/lib/kitchen-delivery-mode.pure";
import { resolveOutletKitchenDeliveryMode } from "@/lib/kitchen-delivery-mode";
import { createRelayJobInTx } from "@/lib/print-job-relay.service";

async function enqueueAuxChit(input: {
  organizationId: string;
  ticketId: string;
  lineIds: string[];
  documentType: "KITCHEN_CANCEL" | "KITCHEN_MOVE";
}) {
  if (input.lineIds.length === 0) return;
  const ticket = await prisma.ticket.findFirst({
    where: { id: input.ticketId, organizationId: input.organizationId },
    include: {
      outlet: true,
      table: { include: { hall: true } },
      lines: {
        where: { id: { in: input.lineIds } },
        include: {
          menuItem: { select: { station: true, categoryId: true, name: true } },
          modifiers: true,
        },
      },
    },
  });
  if (!ticket || ticket.lines.length === 0) return;

  const deliveryMode = await resolveOutletKitchenDeliveryMode({
    organizationId: input.organizationId,
    outletId: ticket.outletId,
    capTill: ticket.outlet.capTill,
    stored: ticket.outlet.kitchenDeliveryMode,
  });
  if (!deliveryModeUsesPrint(deliveryMode)) return;

  const { routes } = await routeKitchenPrintJobs({
    organizationId: input.organizationId,
    outletId: ticket.outletId,
    ticketId: ticket.id,
    tableId: ticket.tableId,
    hallId: ticket.table?.hallId ?? null,
    deviceId: ticket.deviceId,
    lines: ticket.lines,
  });
  const printers = await prisma.fnbPrinter.findMany({
    where: { organizationId: input.organizationId, outletId: ticket.outletId },
  });

  await prisma.$transaction(async (tx) => {
    for (const route of routes) {
      const routedLines = ticket.lines.filter((l) => route.lineIds.includes(l.id));
      const printer = printers.find((p) => p.id === route.fnbPrinterId);
      const bytes = renderKitchenEscpos({
        tableCode: ticket.table?.code ?? null,
        waiter: ticket.waiterLabel,
        guests: ticket.covers,
        station: routedLines[0]?.menuItem?.station ?? "MAIN",
        course: routedLines[0]?.courseNumber ?? 0,
        void: input.documentType === "KITCHEN_CANCEL",
        reprint: false,
        copy: false,
        lines: routedLines,
        widthMm: printer?.widthMm ?? 80,
        codePage: printer?.codePage ?? "CP857",
      });
      await createRelayJobInTx(tx, {
        organizationId: input.organizationId,
        ticketId: ticket.id,
        type: input.documentType,
        meta: { lineIds: routedLines.map((l) => l.id), aux: true },
        payloadB64: bytes.toString("base64"),
        printerId: route.fnbPrinterId,
        fnbPrinterId: route.fnbPrinterId,
        relayDeviceId: route.relayDeviceId,
        clientOpId: null,
      });
    }
  });
}

export async function enqueueKitchenVoidChit(input: {
  organizationId: string;
  ticketId: string;
  lineId: string;
  previousKitchenStatus: string;
}) {
  if (input.previousKitchenStatus === "NEW") return;
  await enqueueAuxChit({
    organizationId: input.organizationId,
    ticketId: input.ticketId,
    lineIds: [input.lineId],
    documentType: "KITCHEN_CANCEL",
  });
}

export async function enqueueKitchenMoveChit(input: {
  organizationId: string;
  ticketId: string;
  lineIds: string[];
}) {
  await enqueueAuxChit({
    organizationId: input.organizationId,
    ticketId: input.ticketId,
    lineIds: input.lineIds,
    documentType: "KITCHEN_MOVE",
  });
}