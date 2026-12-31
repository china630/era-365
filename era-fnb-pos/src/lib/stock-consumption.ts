import { SATELLITE_FB_STOCK_CONSUMPTION_COMPLETED } from "@era/contracts";
import { prisma } from "@/lib/prisma";
import { dispatchSatelliteEvent } from "@/lib/dispatch-satellite-event";

export async function isStockConsumptionEnabledForOrg(
  organizationId: string,
  outletId?: string | null,
): Promise<boolean> {
  const { getFnbSetting } = await import("@/lib/fnb-settings");
  return Boolean(
    await getFnbSetting("stock.consumptionEnabled", {
      org: organizationId,
      outlet: outletId,
    }),
  );
}

export type StockLineShape = {
  id: string;
  kitchenStatus: string;
  qty: number;
  description: string;
  menuItem?: { recipeSku?: string | null; plu?: string | null } | null;
};

/** Spec §22.6.4 — stock outlet follows kitchen origin, not ticket outlet after transfer. */
export function stockOutletIdForTicketLine(
  line: { kitchenOriginOutletId?: string | null },
  ticketOutletId: string,
): string {
  return line.kitchenOriginOutletId ?? ticketOutletId;
}

/** VOID lines never deplete recipe/stock (AC-FNB-INV deny). */
export function buildStockConsumptionLines(
  lines: StockLineShape[],
): Array<{ sku: string; qty: number; description: string }> {
  return lines
    .filter((l) => l.kitchenStatus !== "VOID")
    .map((l) => {
      const sku = l.menuItem?.recipeSku?.trim() || l.menuItem?.plu?.trim() || "";
      return {
        sku,
        qty: l.qty,
        description: l.description,
      };
    })
    .filter((row) => row.sku.length > 0);
}

export async function dispatchStockConsumptionIfEnabled(
  ticketId: string,
  paymentMethod: string,
  amountAzn: number,
): Promise<void> {
  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: {
      outlet: true,
      lines: { include: { menuItem: true } },
    },
  });
  if (!ticket) return;

  if (
    !(await isStockConsumptionEnabledForOrg(ticket.organizationId, ticket.outletId))
  ) {
    return;
  }

  const lineShapes = ticket.lines.map((line) => ({
    line,
    stockOutletId: stockOutletIdForTicketLine(line, ticket.outletId),
  }));
  const byOutlet = new Map<string, typeof lineShapes>();
  for (const row of lineShapes) {
    const bucket = byOutlet.get(row.stockOutletId) ?? [];
    bucket.push(row);
    byOutlet.set(row.stockOutletId, bucket);
  }

  for (const [stockOutletId, bucket] of byOutlet) {
    const lines = buildStockConsumptionLines(bucket.map((b) => b.line));
    if (lines.length === 0) continue;
    const outlet =
      stockOutletId === ticket.outletId
        ? ticket.outlet
        : await prisma.outlet.findFirst({
            where: { id: stockOutletId, organizationId: ticket.organizationId },
          });
    if (!outlet) continue;

    await dispatchSatelliteEvent({
      type: SATELLITE_FB_STOCK_CONSUMPTION_COMPLETED,
      payload: {
        ticketId: ticket.id,
        outletId: stockOutletId,
        outletCode: outlet.code,
        paymentMethod,
        amountAzn,
        currency: "AZN",
        lines,
      },
    });
  }
}
