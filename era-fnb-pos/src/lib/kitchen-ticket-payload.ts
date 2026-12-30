import type { KitchenDeliveryMode, TicketLine, TicketLineModifier } from "@prisma/client";

type TicketWithRelations = {
  id: string;
  waiterLabel: string | null;
  outlet: { code: string; name: string };
  table: { code: string; hall: { name: string } | null } | null;
};

type LineWithMods = TicketLine & {
  modifiers: TicketLineModifier[];
  menuItem: { station: string } | null;
};

export function buildKitchenTicketPayload(input: {
  batchId: string;
  deliveryMode: KitchenDeliveryMode;
  source: string;
  ticket: TicketWithRelations;
  lines: LineWithMods[];
  copy: boolean;
  locale?: string;
}): Record<string, unknown> {
  return {
    batchId: input.batchId,
    deliveryMode: input.deliveryMode,
    source: input.source,
    copy: input.copy,
    outlet: input.ticket.outlet.name,
    outletCode: input.ticket.outlet.code,
    table: input.ticket.table?.code ?? null,
    hall: input.ticket.table?.hall?.name ?? null,
    ticketId: input.ticket.id,
    waiter: input.ticket.waiterLabel,
    firedAt: new Date().toISOString(),
    locale: input.locale || "az",
    lines: input.lines.map((line) => ({
      lineId: line.id,
      qty: line.qty,
      description: line.description,
      courseNumber: line.courseNumber,
      notes: line.notes,
      seatNo: line.seatNo,
      station: line.menuItem?.station ?? "MAIN",
      modifiers: line.modifiers.map((m) => m.name),
    })),
  };
}