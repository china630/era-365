import type { PrintJob } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { renderKitchenEscpos } from "@/lib/escpos/render-kitchen";
import { renderPrecheckEscpos } from "@/lib/escpos/render-precheck";
import { buildKitchenRenderV1, buildPrecheckRenderV1 } from "@/lib/kitchen-render-v1";
import { resolveKitchenPrintLocale } from "@/lib/kitchen-print-locale";
import { mergeRelayPayload } from "@/lib/relay-print-payload";

const KITCHEN_TYPES = new Set(["KITCHEN_TICKET", "BAR_TICKET", "KITCHEN_CANCEL", "KITCHEN_MOVE"]);

function lineIdsFromPayload(payload: Record<string, unknown> | null): string[] {
  if (!payload) return [];
  if (Array.isArray(payload.lineIds)) {
    return payload.lineIds.filter((id): id is string => typeof id === "string");
  }
  const kitchen = payload.kitchenRenderV1 as { lines?: unknown } | undefined;
  if (kitchen && Array.isArray(payload.lineIds)) {
    return payload.lineIds.filter((id): id is string => typeof id === "string");
  }
  if (Array.isArray(payload.lines)) {
    return payload.lines
      .map((row) => (row && typeof row === "object" ? (row as { lineId?: unknown }).lineId : null))
      .filter((id): id is string => typeof id === "string");
  }
  return [];
}

/** Rebuild structured relay payload after a printer is configured (retry of FAILED jobs). */
export async function rebuildRelayPayloadForJob(
  organizationId: string,
  job: PrintJob,
): Promise<Record<string, unknown> | null> {
  if (!job.ticketId || !job.fnbPrinterId) return null;
  const printer = await prisma.fnbPrinter.findFirst({
    where: { id: job.fnbPrinterId, organizationId },
  });
  if (!printer) return null;
  const ticket = await prisma.ticket.findFirst({
    where: { id: job.ticketId, organizationId },
    include: {
      table: true,
      outlet: true,
      lines: { include: { modifiers: true, menuItem: { select: { station: true } } } },
    },
  });
  if (!ticket) return null;
  const payload =
    job.payload && typeof job.payload === "object" && !Array.isArray(job.payload)
      ? { ...(job.payload as Record<string, unknown>) }
      : {};
  const locale = await resolveKitchenPrintLocale(organizationId, ticket.outletId);
  const wantedIds = lineIdsFromPayload(payload);

  if (job.type === "PRECHECK") {
    const lines = ticket.lines
      .filter((l) => l.kitchenStatus !== "VOID")
      .map((l) => ({
        qty: l.qty,
        name: l.description,
        amountAzn: Math.round(Number(l.unitPriceAzn) * l.qty * 100) / 100,
      }));
    const precheckRenderV1 = buildPrecheckRenderV1({
      tableCode: ticket.table?.code ?? null,
      waiter: ticket.waiterLabel,
      guests: ticket.covers,
      lines,
      totalAzn: Number(ticket.totalAzn),
      reprint: true,
      copy: Boolean(payload.copy),
      widthMm: printer.widthMm,
      codePage: printer.codePage,
      locale,
    });
    const payloadB64 = renderPrecheckEscpos({
      tableCode: precheckRenderV1.tableCode,
      waiter: precheckRenderV1.waiter,
      guests: precheckRenderV1.guests,
      lines,
      totalAzn: precheckRenderV1.totalAzn,
      reprint: precheckRenderV1.reprint,
      copy: precheckRenderV1.copy,
      widthMm: printer.widthMm,
      codePage: printer.codePage,
    }).toString("base64");
    return mergeRelayPayload(payload, payloadB64, printer.id, { precheckRenderV1 });
  }

  if (!KITCHEN_TYPES.has(job.type)) return null;
  const sourceLines =
    wantedIds.length > 0
      ? ticket.lines.filter((l) => wantedIds.includes(l.id))
      : ticket.lines.filter((l) => l.kitchenStatus !== "VOID" && l.kitchenStatus !== "NEW");
  if (sourceLines.length === 0) return null;
  const kitchenRenderV1 = buildKitchenRenderV1({
    tableCode: ticket.table?.code ?? null,
    waiter: ticket.waiterLabel,
    guests: ticket.covers,
    station: sourceLines[0]?.menuItem?.station ?? "MAIN",
    course: sourceLines[0]?.courseNumber ?? 0,
    void: job.type === "KITCHEN_CANCEL",
    reprint: true,
    copy: Boolean(payload.copy),
    widthMm: printer.widthMm,
    codePage: printer.codePage,
    locale,
    lines: sourceLines,
  });
  const payloadB64 = renderKitchenEscpos({
    tableCode: kitchenRenderV1.tableCode,
    waiter: kitchenRenderV1.waiter,
    guests: kitchenRenderV1.guests,
    station: kitchenRenderV1.station,
    course: kitchenRenderV1.course,
    void: kitchenRenderV1.void,
    reprint: kitchenRenderV1.reprint,
    copy: kitchenRenderV1.copy,
    lines: sourceLines,
    widthMm: printer.widthMm,
    codePage: printer.codePage,
  }).toString("base64");
  return mergeRelayPayload(
    { ...payload, lineIds: sourceLines.map((l) => l.id) },
    payloadB64,
    printer.id,
    { kitchenRenderV1 },
  );
}
