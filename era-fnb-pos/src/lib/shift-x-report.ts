import { prisma } from "@/lib/prisma";

function money(n: number): number {
  return Math.round(n * 100) / 100;
}

export type ShiftXSlice = { name: string; count: number; total: number };

export type ShiftXReport = {
  shiftId: string;
  salesTotal: number;
  checkCount: number;
  tenders: ShiftXSlice[];
  waiters: ShiftXSlice[];
  halls: ShiftXSlice[];
  roomCharge: ShiftXSlice[];
  refunds: { count: number; total: number };
  voids: { count: number; total: number };
  fiscal: ShiftXSlice[];
  hotelFiscalNote: string;
};

function bump(map: Map<string, ShiftXSlice>, name: string, total: number) {
  const row = map.get(name) ?? { name, count: 0, total: 0 };
  row.count += 1;
  row.total = money(row.total + total);
  map.set(name, row);
}

/** Shift-scoped X slices. Closed-check sales must equal the sum of closed ticket totals. */
export async function buildShiftXReport(organizationId: string, shiftId: string): Promise<ShiftXReport | null> {
  const shift = await prisma.posShift.findFirst({
    where: { id: shiftId, organizationId },
    select: { id: true, outletId: true },
  });
  if (!shift) return null;

  const closed = await prisma.ticket.findMany({
    where: { organizationId, shiftId, status: "CLOSED" },
    include: {
      payments: { where: { status: "APPROVED" } },
      table: { include: { hall: true } },
      lines: { select: { kitchenStatus: true, qty: true, unitPriceAzn: true } },
    },
  });

  const tenders = new Map<string, ShiftXSlice>();
  const waiters = new Map<string, ShiftXSlice>();
  const halls = new Map<string, ShiftXSlice>();
  const roomCharge = new Map<string, ShiftXSlice>();
  const fiscal = new Map<string, ShiftXSlice>();
  let salesTotal = 0;
  let refundTotal = 0;
  let refundCount = 0;
  let voidTotal = 0;
  let voidCount = 0;
  let hotelFiscal = 0;

  for (const ticket of closed) {
    const total = Number(ticket.totalAzn);
    salesTotal += total;
    bump(waiters, ticket.waiterLabel || ticket.openedByName || "—", total);
    bump(halls, ticket.table?.hall?.name || "—", total);
    const fiscalKey = ticket.fiscalStatus || "NONE";
    bump(fiscal, fiscalKey, total);
    if (ticket.fiscalRoute === "VIA_HOTEL_HUB" || ticket.fiscalStatus === "DELEGATED_HOTEL") {
      hotelFiscal += 1;
    }
    if (ticket.roomChargeReservationId || ticket.roomNumberLabel) {
      const label = `${ticket.roomNumberLabel || ticket.roomChargeReservationId || "room"} ${ticket.guestName || ""}`.trim();
      bump(roomCharge, label, total);
    }
    if (ticket.payments.length === 0) {
      bump(tenders, (ticket.paymentMethod || "UNKNOWN").toUpperCase(), total);
    } else {
      for (const pay of ticket.payments) {
        bump(tenders, pay.method, Number(pay.amountAzn));
      }
    }
    for (const line of ticket.lines) {
      if (line.kitchenStatus === "VOID") {
        voidCount += 1;
        voidTotal += line.qty * Number(line.unitPriceAzn);
      }
    }
  }

  const refunds = await prisma.ticketPayment.findMany({
    where: {
      organizationId,
      status: "REFUNDED",
      ticket: { shiftId, status: "CLOSED" },
    },
    select: { amountAzn: true },
  });
  for (const row of refunds) {
    refundCount += 1;
    refundTotal += Number(row.amountAzn);
  }

  return {
    shiftId,
    salesTotal: money(salesTotal),
    checkCount: closed.length,
    tenders: [...tenders.values()],
    waiters: [...waiters.values()],
    halls: [...halls.values()],
    roomCharge: [...roomCharge.values()],
    refunds: { count: refundCount, total: money(refundTotal) },
    voids: { count: voidCount, total: money(voidTotal) },
    fiscal: [...fiscal.values()],
    hotelFiscalNote: hotelFiscal > 0 ? "VIA_HOTEL_HUB: fiskal otel tərəfindən" : "",
  };
}

/** Pure fixture helper: sales total equals the sum of closed check totals. */
export function salesMatchClosedChecks(closedTotals: number[], salesTotal: number): boolean {
  const sum = money(closedTotals.reduce((acc, n) => acc + n, 0));
  return sum === money(salesTotal);
}
