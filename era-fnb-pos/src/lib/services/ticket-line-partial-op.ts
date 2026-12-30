import type { TicketLineOp } from "@prisma/client";
import type { LineOpTx } from "@/lib/prisma-tx";

type LineRow = {
  id: string;
  ticketId: string;
  organizationId: string;
  description: string;
  qty: number;
  unitPriceAzn: { toString(): string } | number | string;
  kitchenStatus: string;
  menuItemId: string | null;
  seatNo: number | null;
  notes: string | null;
  firedAt: Date | null;
  kitchenStatusRaw?: string;
};

export type LineOpPatch = {
  lineOp: TicketLineOp;
  lineOpReasonId: string | null;
  lineOpBy: string;
  lineOpAt: Date;
  kitchenStatus?: "VOID";
  notes?: string;
  priceOverrideBy?: string;
};

/**
 * Apply VOID/IKRAM/ZAY to all or part of a line. Partial qty splits: remainder stays, split portion gets the op.
 */
export async function applyLineOpWithOptionalQty(
  tx: LineOpTx,
  line: LineRow,
  opQty: number | undefined,
  buildPatch: (targetLineId: string) => LineOpPatch,
): Promise<void> {
  const totalQty = line.qty;
  const requested = opQty == null || !Number.isFinite(opQty) ? totalQty : Math.floor(opQty);
  if (requested <= 0 || requested > totalQty) {
    throw new Error("Invalid quantity");
  }

  if (requested === totalQty) {
    await tx.ticketLine.update({
      where: { id: line.id },
      data: buildPatch(line.id),
    });
    return;
  }

  const remainder = totalQty - requested;
  await tx.ticketLine.update({
    where: { id: line.id },
    data: { qty: remainder },
  });

  const unit = Number(line.unitPriceAzn);
  const split = await tx.ticketLine.create({
    data: {
      organizationId: line.organizationId,
      ticketId: line.ticketId,
      description: line.description,
      qty: requested,
      unitPriceAzn: unit,
      kitchenStatus: line.kitchenStatus as never,
      menuItemId: line.menuItemId,
      seatNo: line.seatNo,
      notes: line.notes,
      firedAt: line.firedAt,
    },
  });

  await tx.ticketLine.update({
    where: { id: split.id },
    data: buildPatch(split.id),
  });
}