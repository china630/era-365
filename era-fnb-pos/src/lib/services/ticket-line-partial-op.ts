import type { TicketLineOp } from "@prisma/client";
import type { LineOpTx } from "@/lib/prisma-tx";

export class InvalidLineOpQtyError extends Error {
  constructor() {
    super("Invalid quantity");
    this.name = "InvalidLineOpQtyError";
  }
}

type LineModifierRow = {
  organizationId: string;
  modifierId: string | null;
  name: string;
  priceDeltaAzn: { toString(): string } | number | string;
  qty: number;
};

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
  courseNumber?: number;
  scheduledFireAt?: Date | null;
  movedFromTicketId?: string | null;
  servedAt?: Date | null;
  modifiers?: LineModifierRow[];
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

async function copyLineModifiers(
  tx: LineOpTx,
  organizationId: string,
  fromLineId: string,
  toLineId: string,
  embedded?: LineModifierRow[],
) {
  const mods =
    embedded ??
    (await tx.ticketLineModifier.findMany({
      where: { lineId: fromLineId, organizationId },
    }));
  for (const m of mods) {
    await tx.ticketLineModifier.create({
      data: {
        organizationId,
        lineId: toLineId,
        modifierId: m.modifierId,
        name: m.name,
        priceDeltaAzn: Number(m.priceDeltaAzn),
        qty: m.qty,
      },
    });
  }
}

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
    throw new InvalidLineOpQtyError();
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
      courseNumber: line.courseNumber ?? 1,
      scheduledFireAt: line.scheduledFireAt ?? null,
      movedFromTicketId: line.movedFromTicketId ?? null,
      servedAt: line.servedAt ?? null,
    },
  });

  await copyLineModifiers(tx, line.organizationId, line.id, split.id, line.modifiers);

  await tx.ticketLine.update({
    where: { id: split.id },
    data: buildPatch(split.id),
  });
}