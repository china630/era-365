import { prisma } from "@/lib/prisma";
import { notifyLineReady } from "@/lib/kitchen-notifications.service";

const KDS_LINE_INCLUDE = {
  ticket: { include: { table: true, outlet: true } },
  modifiers: true,
} as const;

export async function updateTicketLineKitchenStatus(
  lineId: string,
  kitchenStatus: "IN_PREP" | "DONE",
) {
  const at = new Date();
  const data =
    kitchenStatus === "IN_PREP"
      ? { kitchenStatus, inPrepAt: at }
      : { kitchenStatus, doneAt: at };
  const updated = await prisma.ticketLine.update({
    where: { id: lineId },
    data,
    include: KDS_LINE_INCLUDE,
  });
  if (kitchenStatus === "DONE") {
    await notifyLineReady({
      organizationId: updated.organizationId,
      outletId: updated.ticket.outletId,
      ticketId: updated.ticketId,
      lineId: updated.id,
      description: updated.description,
      qty: updated.qty,
      tableCode: updated.ticket?.table?.code ?? null,
      waiterLabel: updated.ticket?.waiterLabel ?? null,
    });
  }
  return updated;
}