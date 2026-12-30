import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { deliveryModeUsesScreen } from "@/lib/kitchen-delivery-mode.pure";
import { resolveOutletKitchenDeliveryMode } from "@/lib/kitchen-delivery-mode";

const KDS_LINE_INCLUDE = {
  ticket: { include: { table: true, outlet: true } },
  modifiers: true,
} as const;

export function listKdsActiveTicketLines(outletId?: string | null) {
  const organizationId = requestOrganizationId();
  return prisma.ticketLine.findMany({
    where: {
      organizationId,
      kitchenStatus: { in: ["FIRED", "IN_PREP", "DONE"] },
      servedAt: null,
      ...(outletId ? { ticket: { outletId } } : {}),
    },
    include: KDS_LINE_INCLUDE,
    orderBy: [{ firedAt: "asc" }, { ticket: { openedAt: "asc" } }],
    take: 200,
  });
}

export function findTicketLineById(lineId: string) {
  return prisma.ticketLine.findUnique({
    where: { id: lineId },
    include: KDS_LINE_INCLUDE,
  });
}

export { updateTicketLineKitchenStatus } from "@/lib/kds-line-update.service";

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