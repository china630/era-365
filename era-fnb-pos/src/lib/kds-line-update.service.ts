import { prisma } from "@/lib/prisma";
import { notifyLineReady } from "@/lib/kitchen-notifications.service";
import { KDS_VOID_ACK_MARKER } from "@/lib/kitchen-ui.pure";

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
      recipientStaffRosterId: updated.ticket?.waiterStaffRosterId ?? null,
    });
  }
  return updated;
}

export async function acknowledgeKdsVoidLine(lineId: string) {
  const line = await prisma.ticketLine.findUnique({ where: { id: lineId } });
  if (!line || line.kitchenStatus !== "VOID" || !line.firedAt) {
    return null;
  }
  const notes = line.notes?.includes(KDS_VOID_ACK_MARKER)
    ? line.notes
    : [line.notes?.trim(), KDS_VOID_ACK_MARKER].filter(Boolean).join(" ");
  return prisma.ticketLine.update({
    where: { id: lineId },
    data: { notes },
    include: KDS_LINE_INCLUDE,
  });
}