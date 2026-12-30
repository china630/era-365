import type { Prisma } from "@prisma/client";
import type { SatelliteTransactionClient } from "@era/satellite-kit/tenancy";
import { prisma } from "@/lib/prisma";
import { renderKitchenEscpos } from "@/lib/escpos/render-kitchen";
import { routeKitchenPrintJobs } from "@/lib/kitchen-print-routing";
import { deliveryModeUsesPrint } from "@/lib/kitchen-delivery-mode.pure";
import { resolveOutletKitchenDeliveryMode } from "@/lib/kitchen-delivery-mode";
import { createRelayJobInTx } from "@/lib/print-job-relay.service";
import { buildKitchenRenderV1 } from "@/lib/kitchen-render-v1";
import { resolveKitchenPrintLocale } from "@/lib/kitchen-print-locale";

type AuxTx = SatelliteTransactionClient | Prisma.TransactionClient;

async function enqueueAuxChit(input: {
  organizationId: string;
  ticketId: string;
  lineIds: string[];
  documentType: "KITCHEN_CANCEL" | "KITCHEN_MOVE";
  /** Print from this outlet kitchen (cross-outlet transfer: source kitchen). */
  kitchenOutletId?: string | null;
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

  const kitchenOutletId = input.kitchenOutletId?.trim() || ticket.outletId;
  const kitchenOutlet =
    kitchenOutletId === ticket.outletId
      ? ticket.outlet
      : await prisma.outlet.findFirst({
          where: { id: kitchenOutletId, organizationId: input.organizationId },
        });
  if (!kitchenOutlet) return;

  const deliveryMode = await resolveOutletKitchenDeliveryMode({
    organizationId: input.organizationId,
    outletId: kitchenOutletId,
    capTill: kitchenOutlet.capTill,
    stored: kitchenOutlet.kitchenDeliveryMode,
  });
  if (!deliveryModeUsesPrint(deliveryMode)) return;

  const locale = await resolveKitchenPrintLocale(input.organizationId, kitchenOutletId);
  const { routes } = await routeKitchenPrintJobs({
    organizationId: input.organizationId,
    outletId: kitchenOutletId,
    ticketId: ticket.id,
    tableId: ticket.tableId,
    hallId: ticket.table?.hallId ?? null,
    deviceId: ticket.deviceId,
    lines: ticket.lines,
  });
  const printers = await prisma.fnbPrinter.findMany({
    where: { organizationId: input.organizationId, outletId: kitchenOutletId },
  });

  await prisma.$transaction(async (tx: AuxTx) => {
    for (const route of routes) {
      const routedLines = ticket.lines.filter((l) => route.lineIds.includes(l.id));
      const printer = printers.find((p) => p.id === route.fnbPrinterId);
      const renderInput = {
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
      };
      const bytes = renderKitchenEscpos(renderInput);
      const kitchenRenderV1 = buildKitchenRenderV1({
        ...renderInput,
        copies: route.copies,
        locale,
      });
      await createRelayJobInTx(tx, {
        organizationId: input.organizationId,
        ticketId: ticket.id,
        type: input.documentType,
        meta: { lineIds: routedLines.map((l) => l.id), aux: true, locale },
        payloadB64: bytes.toString("base64"),
        printerId: route.fnbPrinterId,
        fnbPrinterId: route.fnbPrinterId,
        relayDeviceId: route.relayDeviceId,
        clientOpId: null,
        kitchenRenderV1,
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
  kitchenOutletId?: string | null;
}) {
  await enqueueAuxChit({
    organizationId: input.organizationId,
    ticketId: input.ticketId,
    lineIds: input.lineIds,
    documentType: "KITCHEN_MOVE",
    kitchenOutletId: input.kitchenOutletId,
  });
}
