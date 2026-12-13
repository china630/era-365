import { prisma } from '@/lib/prisma';
import { toDecimal, decimalToNumber } from '@/lib/decimal';
import { hotelDateKey } from '@/lib/hotel-calendar';
import { inclusiveRateWindow, scheduleChannelAriPush } from '@/lib/channel/channel-ari-hooks';
import {
  civilDate,
  datesMatchingWeekdays,
  evaluateStayRestrictions,
  MAX_RESTRICTION_BULK_CELLS,
  StayRestrictionError,
  stayNightKeys,
  type RestrictionCell,
} from '@/lib/services/rate-restriction-core';

export { StayRestrictionError } from '@/lib/services/rate-restriction-core';

export type RestrictionWrite = {
  price?: number | null;
  minStayArrival?: number | null;
  minStayThrough?: number | null;
  maxStay?: number | null;
  closedToArrival?: boolean;
  closedToDeparture?: boolean;
  stopSell?: boolean;
};

const CELL_SELECT = {
  id: true,
  ratePlanId: true,
  roomTypeId: true,
  date: true,
  amount: true,
  currencyCode: true,
  minStayArrival: true,
  minStayThrough: true,
  maxStay: true,
  closedToArrival: true,
  closedToDeparture: true,
  stopSell: true,
} as const;

function ymdOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function assertPrice(price: number) {
  if (!Number.isFinite(price) || price < 0) throw new Error('Rate amount must be >= 0');
}

function hasWrite(fields: RestrictionWrite): boolean {
  return (
    fields.price !== undefined ||
    fields.minStayArrival !== undefined ||
    fields.minStayThrough !== undefined ||
    fields.maxStay !== undefined ||
    fields.closedToArrival !== undefined ||
    fields.closedToDeparture !== undefined ||
    fields.stopSell !== undefined
  );
}

function restrictionData(fields: RestrictionWrite): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  if (fields.minStayArrival !== undefined) data.minStayArrival = fields.minStayArrival;
  if (fields.minStayThrough !== undefined) data.minStayThrough = fields.minStayThrough;
  if (fields.maxStay !== undefined) data.maxStay = fields.maxStay;
  if (fields.closedToArrival !== undefined) data.closedToArrival = fields.closedToArrival;
  if (fields.closedToDeparture !== undefined) data.closedToDeparture = fields.closedToDeparture;
  if (fields.stopSell !== undefined) data.stopSell = fields.stopSell;
  if (fields.price !== undefined) {
    if (fields.price === null) {
      data.amount = null;
    } else {
      assertPrice(fields.price);
      data.amount = toDecimal(fields.price);
      data.source = 'MANUAL';
      data.lockedAt = new Date();
    }
  }
  return data;
}

function serializeCell(row: {
  id: string;
  ratePlanId: string;
  roomTypeId: string;
  date: Date;
  amount: { toNumber(): number } | null;
  currencyCode: string;
  minStayArrival: number | null;
  minStayThrough: number | null;
  maxStay: number | null;
  closedToArrival: boolean;
  closedToDeparture: boolean;
  stopSell: boolean;
  roomType?: { code: string; name: string };
  ratePlan?: { code: string; name: string };
}) {
  return {
    id: row.id,
    ratePlanId: row.ratePlanId,
    roomTypeId: row.roomTypeId,
    roomTypeCode: row.roomType?.code,
    roomTypeName: row.roomType?.name,
    ratePlanCode: row.ratePlan?.code,
    ratePlanName: row.ratePlan?.name,
    date: ymdOf(row.date),
    price: row.amount == null ? null : decimalToNumber(row.amount),
    currencyCode: row.currencyCode,
    minStayArrival: row.minStayArrival,
    minStayThrough: row.minStayThrough,
    maxStay: row.maxStay,
    closedToArrival: row.closedToArrival,
    closedToDeparture: row.closedToDeparture,
    stopSell: row.stopSell,
  };
}

export async function listRateRestrictionMatrix(input: {
  from: string;
  to: string;
  roomTypeId?: string;
  ratePlanId?: string;
}) {
  const from = civilDate(input.from);
  const to = civilDate(input.to);
  if (to < from) throw new Error('Date range is invalid');

  const [roomTypes, ratePlans, rows] = await Promise.all([
    prisma.roomType.findMany({
      where: { active: true, ...(input.roomTypeId ? { id: input.roomTypeId } : {}) },
      select: { id: true, code: true, name: true },
      orderBy: { code: 'asc' },
    }),
    prisma.ratePlan.findMany({
      where: { active: true, ...(input.ratePlanId ? { id: input.ratePlanId } : {}) },
      select: { id: true, code: true, name: true, type: true },
      orderBy: { code: 'asc' },
    }),
    prisma.roomTypeRate.findMany({
      where: {
        date: { gte: from, lte: to },
        ...(input.roomTypeId ? { roomTypeId: input.roomTypeId } : {}),
        ...(input.ratePlanId ? { ratePlanId: input.ratePlanId } : {}),
      },
      select: {
        ...CELL_SELECT,
        roomType: { select: { code: true, name: true } },
        ratePlan: { select: { code: true, name: true } },
      },
      orderBy: [{ date: 'asc' }, { roomTypeId: 'asc' }, { ratePlanId: 'asc' }],
    }),
  ]);

  return {
    from: input.from,
    to: input.to,
    roomTypes,
    ratePlans,
    cells: rows.map(serializeCell),
  };
}

async function assertTargets(roomTypeIds: string[], ratePlanIds: string[]) {
  const [rooms, plans] = await Promise.all([
    prisma.roomType.findMany({ where: { id: { in: roomTypeIds } }, select: { id: true } }),
    prisma.ratePlan.findMany({ where: { id: { in: ratePlanIds } }, select: { id: true } }),
  ]);
  if (rooms.length !== new Set(roomTypeIds).size) throw new Error('Room type not found');
  if (plans.length !== new Set(ratePlanIds).size) throw new Error('Rate plan not found');
}

export async function upsertRateRestrictionCell(input: {
  roomTypeId: string;
  ratePlanId: string;
  date: string;
  fields: RestrictionWrite;
}) {
  if (!hasWrite(input.fields)) throw new Error('At least one field is required');
  await assertTargets([input.roomTypeId], [input.ratePlanId]);
  const date = civilDate(input.date);
  const data = restrictionData(input.fields);
  const where = {
    ratePlanId_roomTypeId_date: {
      ratePlanId: input.ratePlanId,
      roomTypeId: input.roomTypeId,
      date,
    },
  };
  const pricing = input.fields.price !== undefined && input.fields.price !== null;
  const row = await prisma.roomTypeRate.upsert({
    where,
    create: {
      ratePlanId: input.ratePlanId,
      roomTypeId: input.roomTypeId,
      date,
      amount: pricing ? toDecimal(input.fields.price as number) : null,
      currencyCode: 'AZN',
      source: pricing ? 'MANUAL' : 'AUTO',
      lockedAt: pricing ? new Date() : null,
      minStayArrival: input.fields.minStayArrival ?? null,
      minStayThrough: input.fields.minStayThrough ?? null,
      maxStay: input.fields.maxStay ?? null,
      closedToArrival: input.fields.closedToArrival ?? false,
      closedToDeparture: input.fields.closedToDeparture ?? false,
      stopSell: input.fields.stopSell ?? false,
    },
    update: data,
    select: CELL_SELECT,
  });
  scheduleChannelAriPush({
    ...inclusiveRateWindow(date, date),
    roomTypeIds: [input.roomTypeId],
  });
  return serializeCell(row);
}

export async function bulkUpsertRateRestrictions(input: {
  from: string;
  to: string;
  weekdays?: number[];
  roomTypeIds: string[];
  ratePlanIds: string[];
  fields: RestrictionWrite;
}) {
  if (!input.roomTypeIds.length || !input.ratePlanIds.length) {
    throw new Error('Select at least one room type and one rate plan');
  }
  if (!hasWrite(input.fields)) throw new Error('At least one field is required');
  const dates =
    input.weekdays && input.weekdays.length === 0
      ? []
      : datesMatchingWeekdays(input.from, input.to, input.weekdays ?? []);
  const cells = dates.length * input.roomTypeIds.length * input.ratePlanIds.length;
  if (cells > MAX_RESTRICTION_BULK_CELLS) {
    throw new Error(`Bulk edit exceeds ${MAX_RESTRICTION_BULK_CELLS} cells`);
  }
  await assertTargets(input.roomTypeIds, input.ratePlanIds);
  if (!dates.length) return { updated: 0 };

  const update = restrictionData(input.fields);
  const pricing = input.fields.price !== undefined && input.fields.price !== null;
  const lockedAt = pricing ? new Date() : null;
  const ops = [];
  for (const roomTypeId of input.roomTypeIds) {
    for (const ratePlanId of input.ratePlanIds) {
      for (const ymd of dates) {
        const date = civilDate(ymd);
        ops.push(
          prisma.roomTypeRate.upsert({
            where: {
              ratePlanId_roomTypeId_date: { ratePlanId, roomTypeId, date },
            },
            create: {
              ratePlanId,
              roomTypeId,
              date,
              amount: pricing ? toDecimal(input.fields.price as number) : null,
              currencyCode: 'AZN',
              source: pricing ? 'MANUAL' : 'AUTO',
              lockedAt,
              minStayArrival: input.fields.minStayArrival ?? null,
              minStayThrough: input.fields.minStayThrough ?? null,
              maxStay: input.fields.maxStay ?? null,
              closedToArrival: input.fields.closedToArrival ?? false,
              closedToDeparture: input.fields.closedToDeparture ?? false,
              stopSell: input.fields.stopSell ?? false,
            },
            update,
          }),
        );
      }
    }
  }

  const chunk = 100;
  for (let i = 0; i < ops.length; i += chunk) {
    await prisma.$transaction(ops.slice(i, i + chunk));
  }

  scheduleChannelAriPush({
    ...inclusiveRateWindow(civilDate(dates[0]!), civilDate(dates[dates.length - 1]!)),
    roomTypeIds: input.roomTypeIds,
  });
  return { updated: ops.length };
}

export async function assertStayRateRestrictions(input: {
  roomTypeId: string;
  ratePlanId: string;
  checkIn: Date;
  checkOut: Date;
  override?: boolean;
  /** Stop-sell only on these hotel nights. Omit to check every occupied night. */
  onlyNights?: string[];
  enforceArrival?: boolean;
  enforceDeparture?: boolean;
  enforceLength?: boolean;
}) {
  if (input.override) return;
  const checkIn = hotelDateKey(input.checkIn);
  const checkOut = hotelDateKey(input.checkOut);
  const nights = stayNightKeys(checkIn, checkOut);
  if (!nights.length) return;
  const dates = [...nights, checkOut].map((ymd) => civilDate(ymd));
  const rows = await prisma.roomTypeRate.findMany({
    where: {
      roomTypeId: input.roomTypeId,
      ratePlanId: input.ratePlanId,
      date: { in: dates },
    },
    select: {
      date: true,
      minStayArrival: true,
      minStayThrough: true,
      maxStay: true,
      closedToArrival: true,
      closedToDeparture: true,
      stopSell: true,
    },
  });
  const cells: RestrictionCell[] = rows.map((row) => ({
    date: ymdOf(row.date),
    minStayArrival: row.minStayArrival,
    minStayThrough: row.minStayThrough,
    maxStay: row.maxStay,
    closedToArrival: row.closedToArrival,
    closedToDeparture: row.closedToDeparture,
    stopSell: row.stopSell,
  }));
  const violation = evaluateStayRestrictions({
    checkIn,
    checkOut,
    cells,
    onlyNights: input.onlyNights,
    enforceArrival: input.enforceArrival,
    enforceDeparture: input.enforceDeparture,
    enforceLength: input.enforceLength,
  });
  if (violation) throw new StayRestrictionError(violation);
}
