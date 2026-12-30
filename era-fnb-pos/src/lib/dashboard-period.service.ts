import { prisma } from "@/lib/prisma";
import { businessDayBounds, currentBusinessDayKey } from "@/lib/business-day";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import {
  calendarDayBeforeYmd,
  deriveListStatus,
  countsAsClosedSale,
  formatCsvTextCell,
} from "@/lib/checks-period.pure";
import { bakuDateKey, bakuHourMinute } from "@era/satellite-kit/time";

export type DashboardPeriodPreset = "today" | "yesterday" | "week" | "custom";

export type DashboardPeriodRange = {
  fromYmd: string;
  toYmd: string;
  preset: DashboardPeriodPreset;
};

export type DashboardCards = {
  closedRevenueAzn: number;
  openTotalAzn: number;
  closedCount: number;
  averageCheckAzn: number;
  guestCount: number;
  averagePerGuestAzn: number;
  discountAzn: number;
  refundAzn: number;
};

export type DashboardPeriodResult = {
  range: DashboardPeriodRange;
  cards: DashboardCards;
  byPaymentMethod: Array<{ method: string; count: number; amountAzn: number }>;
  byWaiter: Array<{ waiter: string; checks: number; guests: number; amountAzn: number }>;
  byCategory: Array<{ category: string; qty: number; amountAzn: number }>;
  topDishes: Array<{ dish: string; qty: number; amountAzn: number }>;
  byHour: Array<{ hour: string; checks: number; amountAzn: number }>;
  businessDayStart: string;
};

function num(v: { toNumber?: () => number } | number): number {
  return typeof v === "number" ? v : Number(v);
}

export async function resolveDashboardRange(
  preset: DashboardPeriodPreset,
  customFrom?: string,
  customTo?: string,
): Promise<DashboardPeriodRange> {
  const profile = await getFnbOrgProfile();
  const today = currentBusinessDayKey(new Date(), profile.businessDayStart);
  if (preset === "today") {
    return { fromYmd: today, toYmd: today, preset };
  }
  if (preset === "yesterday") {
    const ymd = calendarDayBeforeYmd(today);
    return { fromYmd: ymd, toYmd: ymd, preset };
  }
  if (preset === "week") {
    const { start } = businessDayBounds(today, profile.businessDayStart);
    const weekStart = bakuDateKey(new Date(start.getTime() - 6 * 24 * 60 * 60 * 1000));
    return { fromYmd: weekStart, toYmd: today, preset };
  }
  const fromYmd = customFrom?.trim() || today;
  const toYmd = customTo?.trim() || today;
  return { fromYmd, toYmd, preset: "custom" };
}

export async function dashboardPeriodReport(input: {
  outletId: string;
  range: DashboardPeriodRange;
}): Promise<DashboardPeriodResult> {
  const profile = await getFnbOrgProfile();
  const { start, end } = (() => {
    const from = businessDayBounds(input.range.fromYmd, profile.businessDayStart).start;
    const to = businessDayBounds(input.range.toYmd, profile.businessDayStart).end;
    return { start: from, end: to };
  })();

  const [closedTickets, openTickets] = await Promise.all([
    prisma.ticket.findMany({
      where: {
        outletId: input.outletId,
        status: "CLOSED",
        closedAt: { gte: start, lte: end },
      },
      include: {
        lines: {
          where: { kitchenStatus: { not: "VOID" } },
          include: {
            menuItem: { select: { category: { select: { name: true } } } },
          },
        },
        payments: { select: { status: true, amountAzn: true, method: true } },
        _count: { select: { movedLines: true } },
      },
    }),
    prisma.ticket.findMany({
      where: { outletId: input.outletId, status: { in: ["OPEN", "HELD"] } },
      select: { totalAzn: true, covers: true },
    }),
  ]);

  const saleTickets = closedTickets.filter((ticket) => {
    const listStatus = deriveListStatus({
      status: ticket.status,
      mergedIntoTicketId: ticket.mergedIntoTicketId,
      movedLinesFromCount: ticket._count.movedLines,
      totalAzn: num(ticket.totalAzn),
    });
    return countsAsClosedSale({
      status: ticket.status,
      mergedIntoTicketId: ticket.mergedIntoTicketId,
      listStatus,
    });
  });

  let closedRevenueAzn = 0;
  let discountAzn = 0;
  let refundAzn = 0;
  let guestCount = 0;
  const byPayment = new Map<string, { count: number; amountAzn: number }>();
  const byWaiter = new Map<string, { checks: number; guests: number; amountAzn: number }>();
  const byCategory = new Map<string, { qty: number; amountAzn: number }>();
  const byDish = new Map<string, { qty: number; amountAzn: number }>();
  const byHour = new Map<string, { checks: number; amountAzn: number }>();

  for (const ticket of saleTickets) {
    const total = num(ticket.totalAzn);
    closedRevenueAzn += total;
    discountAzn += num(ticket.discountAzn);
    guestCount += ticket.covers;
    const waiter = ticket.waiterLabel?.trim() || "—";
    const w = byWaiter.get(waiter) ?? { checks: 0, guests: 0, amountAzn: 0 };
    w.checks += 1;
    w.guests += ticket.covers;
    w.amountAzn += total;
    byWaiter.set(waiter, w);

    for (const pay of ticket.payments) {
      if (pay.status !== "APPROVED" && pay.status !== "REFUNDED") continue;
      const method = String(pay.method);
      const amt = num(pay.amountAzn);
      if (pay.status === "REFUNDED" || amt < 0) {
        refundAzn += Math.abs(amt);
        continue;
      }
      const bucket = byPayment.get(method) ?? { count: 0, amountAzn: 0 };
      bucket.count += 1;
      bucket.amountAzn += amt;
      byPayment.set(method, bucket);
    }

    const closedAt = ticket.closedAt ?? ticket.openedAt;
    const { hour: h0 } = bakuHourMinute(closedAt);
    const hour = `${String(h0).padStart(2, "0")}:00`;
    const h = byHour.get(hour) ?? { checks: 0, amountAzn: 0 };
    h.checks += 1;
    h.amountAzn += total;
    byHour.set(hour, h);

    for (const line of ticket.lines) {
      const qty = line.qty;
      const lineTotal = num(line.unitPriceAzn) * qty;
      const cat = line.menuItem?.category?.name?.trim() || "—";
      const c = byCategory.get(cat) ?? { qty: 0, amountAzn: 0 };
      c.qty += qty;
      c.amountAzn += lineTotal;
      byCategory.set(cat, c);
      const dish = line.description.trim() || "—";
      const d = byDish.get(dish) ?? { qty: 0, amountAzn: 0 };
      d.qty += qty;
      d.amountAzn += lineTotal;
      byDish.set(dish, d);
    }
  }

  const openTotalAzn = openTickets.reduce((sum, t) => sum + num(t.totalAzn), 0);
  const closedCount = saleTickets.length;
  const averageCheckAzn = closedCount ? closedRevenueAzn / closedCount : 0;
  const averagePerGuestAzn = guestCount ? closedRevenueAzn / guestCount : 0;

  const round2 = (n: number) => Math.round(n * 100) / 100;

  const topDishes = [...byDish.entries()]
    .map(([dish, row]) => ({ dish, qty: row.qty, amountAzn: round2(row.amountAzn) }))
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 10);

  return {
    range: input.range,
    businessDayStart: profile.businessDayStart,
    cards: {
      closedRevenueAzn: round2(closedRevenueAzn),
      openTotalAzn: round2(openTotalAzn),
      closedCount,
      averageCheckAzn: round2(averageCheckAzn),
      guestCount,
      averagePerGuestAzn: round2(averagePerGuestAzn),
      discountAzn: round2(discountAzn),
      refundAzn: round2(refundAzn),
    },
    byPaymentMethod: [...byPayment.entries()]
      .map(([method, row]) => ({ method, count: row.count, amountAzn: round2(row.amountAzn) }))
      .sort((a, b) => b.amountAzn - a.amountAzn),
    byWaiter: [...byWaiter.entries()]
      .map(([waiter, row]) => ({
        waiter,
        checks: row.checks,
        guests: row.guests,
        amountAzn: round2(row.amountAzn),
      }))
      .sort((a, b) => b.amountAzn - a.amountAzn),
    byCategory: [...byCategory.entries()]
      .map(([category, row]) => ({ category, qty: row.qty, amountAzn: round2(row.amountAzn) }))
      .sort((a, b) => b.amountAzn - a.amountAzn),
    topDishes,
    byHour: [...byHour.entries()]
      .map(([hour, row]) => ({ hour, checks: row.checks, amountAzn: round2(row.amountAzn) }))
      .sort((a, b) => a.hour.localeCompare(b.hour)),
  };
}

export function dashboardPeriodToCsv(report: DashboardPeriodResult): string {
  const c = report.cards;
  const lines: string[] = [
    "metric,value",
    `${formatCsvTextCell("closedRevenueAzn")},${c.closedRevenueAzn.toFixed(2)}`,
    `${formatCsvTextCell("openTotalAzn")},${c.openTotalAzn.toFixed(2)}`,
    `${formatCsvTextCell("closedCount")},${c.closedCount}`,
    `${formatCsvTextCell("averageCheckAzn")},${c.averageCheckAzn.toFixed(2)}`,
    `${formatCsvTextCell("guestCount")},${c.guestCount}`,
    `${formatCsvTextCell("averagePerGuestAzn")},${c.averagePerGuestAzn.toFixed(2)}`,
    `${formatCsvTextCell("discountAzn")},${c.discountAzn.toFixed(2)}`,
    `${formatCsvTextCell("refundAzn")},${c.refundAzn.toFixed(2)}`,
    "",
    "paymentMethod,count,amountAzn",
  ];
  for (const row of report.byPaymentMethod) {
    lines.push(
      `${formatCsvTextCell(row.method)},${row.count},${row.amountAzn.toFixed(2)}`,
    );
  }
  lines.push("", "waiter,checks,guests,amountAzn");
  for (const row of report.byWaiter) {
    lines.push(
      `${formatCsvTextCell(row.waiter)},${row.checks},${row.guests},${row.amountAzn.toFixed(2)}`,
    );
  }
  lines.push("", "category,qty,amountAzn");
  for (const row of report.byCategory) {
    lines.push(
      `${formatCsvTextCell(row.category)},${row.qty},${row.amountAzn.toFixed(2)}`,
    );
  }
  lines.push("", "dish,qty,amountAzn");
  for (const row of report.topDishes) {
    lines.push(
      `${formatCsvTextCell(row.dish)},${row.qty},${row.amountAzn.toFixed(2)}`,
    );
  }
  lines.push("", "hour,checks,amountAzn");
  for (const row of report.byHour) {
    lines.push(`${formatCsvTextCell(row.hour)},${row.checks},${row.amountAzn.toFixed(2)}`);
  }
  return lines.join("\n");
}