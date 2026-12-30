import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { deliveryModeUsesScreen } from "@/lib/kitchen-delivery-mode.pure";
import { resolveOutletKitchenDeliveryMode } from "@/lib/kitchen-delivery-mode";

const KDS_LINE_INCLUDE = {
  ticket: { include: { table: true, outlet: true } },
  modifiers: true,
  menuItem: { select: { station: true, categoryId: true } },
} as const;

export async function listKdsActiveTicketLines(outletId?: string | null) {
  const organizationId = requestOrganizationId();
  const now = Date.now();
  const rows = await prisma.ticketLine.findMany({
    where: {
      organizationId,
      kitchenStatus: { in: ["FIRED", "IN_PREP", "DONE", "VOID"] },
      servedAt: null,
      ...(outletId
        ? {
            OR: [
              { kitchenOriginOutletId: outletId },
              {
                kitchenOriginOutletId: null,
                ticket: { outletId },
              },
            ],
          }
        : {}),
    },
    include: KDS_LINE_INCLUDE,
    orderBy: [{ firedAt: "asc" }, { ticket: { openedAt: "asc" } }],
    take: 250,
  });
  return rows.filter((line) => {
    if (line.scheduledFireAt && line.scheduledFireAt.getTime() > now) return false;
    if (line.kitchenStatus === "VOID") {
      if (!line.firedAt) return false;
      if (line.notes?.includes("kds:void-ack")) return false;
      return true;
    }
    return line.kitchenStatus === "FIRED" || line.kitchenStatus === "IN_PREP" || line.kitchenStatus === "DONE";
  });
}

export function findTicketLineById(lineId: string) {
  return prisma.ticketLine.findUnique({
    where: { id: lineId },
    include: KDS_LINE_INCLUDE,
  });
}

export {
  acknowledgeKdsVoidLine,
  updateTicketLineKitchenStatus,
} from "@/lib/kds-line-update.service";

export async function kdsOutletIsScreenOnly(outletId: string): Promise<boolean> {
  const outlet = await prisma.outlet.findUnique({ where: { id: outletId } });
  if (!outlet) return false;
  const mode = await resolveOutletKitchenDeliveryMode({
    organizationId: outlet.organizationId,
    outletId: outlet.id,
    capTill: outlet.capTill,
    stored: outlet.kitchenDeliveryMode,
  });
  return mode === "PRINT" && !deliveryModeUsesScreen(mode);
}