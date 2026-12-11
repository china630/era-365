import { demandPremiumMultiplier, type CalendarDayType } from "@era/contracts";
import {
  getCalendarDaysRange,
  warmCalendarYear,
} from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { decimalToNumber, toDecimal } from "@/lib/decimal";
import {
  inclusiveRateWindow,
  scheduleChannelAriPush,
} from "@/lib/channel/channel-ari-hooks";

const DEFAULT_DEMAND_PREMIUM = Number(
  process.env.HOTEL_AUTO_BAR_DEMAND_PREMIUM ?? "1.5",
);

export type AutoBarPreviewRow = {
  roomTypeId: string;
  roomTypeCode: string;
  date: string;
  baseAmount: number;
  demandPremium: number;
  projectedAmount: number;
  dayType: CalendarDayType;
};

async function resolveBarPlan(): Promise<{ id: string; pricePerNight: number } | null> {
  const plan = await prisma.ratePlan.findFirst({
    where: { type: "BASE", code: "BAR", active: true },
    select: { id: true, pricePerNight: true },
  });
  if (!plan) return null;
  return { id: plan.id, pricePerNight: decimalToNumber(plan.pricePerNight) };
}

/**
 * Clean base for a night. An AUTO cell is already premium × base, so reading
 * it again compounds. Prefer the caller base, then a non-AUTO cell, then the
 * BAR plan price.
 */
export function cleanAutoBarBase(input: {
  baseAmount?: number;
  cellSource?: string | null;
  cellAmount?: number | null;
  planPrice?: number | null;
}): number {
  if (input.baseAmount != null && Number.isFinite(input.baseAmount)) {
    return input.baseAmount;
  }
  if (input.cellSource && input.cellSource !== "AUTO" && input.cellAmount != null) {
    return input.cellAmount;
  }
  if (input.planPrice != null && Number.isFinite(input.planPrice) && input.planPrice > 0) {
    return input.planPrice;
  }
  return 100;
}

function autoBarMayOverwrite(existing: { source: string; lockedAt: Date | null } | null): boolean {
  if (!existing) return true;
  if (existing.lockedAt) return false;
  return existing.source === "AUTO";
}

export async function previewAutoBar(input: {
  from: Date;
  to: Date;
  roomTypeId?: string;
  baseAmount?: number;
}): Promise<{ rows: AutoBarPreviewRow[] }> {
  const barPlan = await resolveBarPlan();
  if (!barPlan) return { rows: [] };
  const barPlanId = barPlan.id;

  const fromIso = input.from.toISOString().slice(0, 10);
  const toIso = input.to.toISOString().slice(0, 10);
  await warmCalendarYear(Number(fromIso.slice(0, 4)));
  const days = await getCalendarDaysRange(fromIso, toIso);

  const roomTypes = await prisma.roomType.findMany({
    where: input.roomTypeId ? { id: input.roomTypeId } : undefined,
    select: { id: true, code: true },
  });

  const existing = await prisma.roomTypeRate.findMany({
    where: {
      ratePlanId: barPlanId,
      date: { gte: input.from, lte: input.to },
      ...(input.roomTypeId ? { roomTypeId: input.roomTypeId } : {}),
    },
    select: { roomTypeId: true, date: true, amount: true, source: true },
  });
  const existingMap = new Map(
    existing.map((r) => [
      `${r.roomTypeId}:${r.date.toISOString().slice(0, 10)}`,
      r,
    ]),
  );

  const rows: AutoBarPreviewRow[] = [];
  for (const rt of roomTypes) {
    for (const day of days) {
      const key = `${rt.id}:${day.date}`;
      const hit = existingMap.get(key);
      const base = cleanAutoBarBase({
        baseAmount: input.baseAmount,
        cellSource: hit?.source,
        cellAmount: hit ? Number(hit.amount) : null,
        planPrice: barPlan.pricePerNight,
      });
      const premium = demandPremiumMultiplier(
        day.dayType as CalendarDayType,
        DEFAULT_DEMAND_PREMIUM,
      );
      rows.push({
        roomTypeId: rt.id,
        roomTypeCode: rt.code,
        date: day.date,
        baseAmount: base,
        demandPremium: premium,
        projectedAmount: Math.round(base * premium * 100) / 100,
        dayType: day.dayType as CalendarDayType,
      });
    }
  }
  return { rows };
}

export async function applyAutoBar(input: {
  from: Date;
  to: Date;
  roomTypeId?: string;
  baseAmount?: number;
  dryRun?: boolean;
}): Promise<{ upserted: number; skippedManual: number }> {
  const barPlan = await resolveBarPlan();
  if (!barPlan) return { upserted: 0, skippedManual: 0 };
  const barPlanId = barPlan.id;

  const preview = await previewAutoBar(input);
  let upserted = 0;
  let skippedManual = 0;

  if (input.dryRun) {
    return { upserted: preview.rows.length, skippedManual: 0 };
  }

  for (const row of preview.rows) {
    const date = new Date(`${row.date}T12:00:00.000Z`);
    const existing = await prisma.roomTypeRate.findUnique({
      where: {
        ratePlanId_roomTypeId_date: {
          ratePlanId: barPlanId,
          roomTypeId: row.roomTypeId,
          date,
        },
      },
    });
    if (!autoBarMayOverwrite(existing)) {
      skippedManual++;
      continue;
    }
    await prisma.roomTypeRate.upsert({
      where: {
        ratePlanId_roomTypeId_date: {
          ratePlanId: barPlanId,
          roomTypeId: row.roomTypeId,
          date,
        },
      },
      create: {
        ratePlanId: barPlanId,
        roomTypeId: row.roomTypeId,
        date,
        amount: toDecimal(row.projectedAmount),
        currencyCode: "AZN",
        source: "AUTO",
      },
      update: {
        amount: toDecimal(row.projectedAmount),
        source: "AUTO",
      },
    });
    upserted++;
  }
  if (upserted > 0) {
    const window = inclusiveRateWindow(input.from, input.to);
    scheduleChannelAriPush({
      ...window,
      roomTypeIds: input.roomTypeId ? [input.roomTypeId] : undefined,
    });
  }
  return { upserted, skippedManual };
}
