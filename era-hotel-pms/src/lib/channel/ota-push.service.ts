import { bakuCivilUtcDate } from '@era/satellite-kit/time';
import { addHotelDays, hotelDateKey } from '@/lib/hotel-calendar';
import { getChannelAvailability } from '@/lib/services/channel.service';
import { logSyncError } from '@/lib/services/channel.service';
import { getHotelPolicy } from '@/lib/services/hotel-policy.service';
import { resolveChannelAdapter } from '@/lib/channel/adapters/registry';
import type { AvailabilityPushRow } from '@/lib/channel/adapters/types';
import type { AriPushWindow } from '@/lib/channel/channel-ari-hooks';
import { applyDerivation } from '@/lib/services/pricing-engine-core';
import { prisma } from '@/lib/prisma';
import { decimalToNumber } from '@/lib/decimal';
import { requestOrganizationId } from '@/lib/request-organization';

/** Default desk push. Full sync covers a sell year. */
export const ARI_DEFAULT_HORIZON_DAYS = 14;
export const ARI_FULL_SYNC_HORIZON_DAYS = 365;

export function channelAriHorizon(kind: 'default' | 'full', fromYmd: string) {
  const days = kind === 'full' ? ARI_FULL_SYNC_HORIZON_DAYS : ARI_DEFAULT_HORIZON_DAYS;
  return { fromYmd, toYmd: addHotelDays(fromYmd, days), days };
}

/** Legacy mappings (no room type) apply to every room. A room-specific mapping replaces them for that room. */
export function rateMappingsForRoom<T extends { roomTypeId?: string | null; otaRateCode?: string | null }>(
  mappings: T[],
  roomTypeId: string,
): T[] {
  const usable = mappings.filter((m) => m.otaRateCode);
  const specific = usable.filter((m) => m.roomTypeId === roomTypeId);
  if (specific.length > 0) return specific;
  return usable.filter((m) => !m.roomTypeId);
}

export function resolveMappedRatePrice(input: {
  directAmount: number | null;
  sellVersionAmount: number | null;
  plan: {
    type: string;
    pricePerNight: number;
    adjustmentMode?: 'PERCENT' | 'FIXED' | null;
    adjustmentValue?: number | null;
    parentAmount?: number | null;
  };
}): number | undefined {
  if (input.directAmount != null) return input.directAmount;
  if (input.sellVersionAmount != null) return input.sellVersionAmount;
  if (input.plan.type !== 'DERIVED') {
    return input.plan.pricePerNight > 0 ? input.plan.pricePerNight : undefined;
  }
  const base =
    input.plan.parentAmount ??
    (input.plan.pricePerNight > 0 ? input.plan.pricePerNight : null);
  if (base == null) return undefined;
  if (input.plan.adjustmentMode && input.plan.adjustmentValue != null) {
    return applyDerivation(base, input.plan.adjustmentMode, input.plan.adjustmentValue).toNumber();
  }
  return input.plan.pricePerNight > 0 ? input.plan.pricePerNight : undefined;
}

async function recordChannelSyncEvent(
  eventType: 'channel.push' | 'channel.pull',
  payload: Record<string, unknown>,
  ok: boolean,
  lastError?: string,
) {
  try {
    await prisma.outboundEventLog.create({
      data: {
        organizationId: requestOrganizationId(),
        eventType,
        payloadJson: JSON.stringify(payload),
        status: ok ? 'SENT' : 'FAILED',
        attempts: 1,
        lastError: lastError ?? null,
      },
    });
  } catch (err) {
    console.error('OutboundEventLog channel sync write failed', err);
  }
}

/**
 * Build ARI push rows: room mapping + rate mappings + stop-sell flag (not room-only).
 */
export async function pushChannelAvailability(
  from: Date,
  to: Date,
  opts?: { roomTypeIds?: string[] },
) {
  const matrix = await getChannelAvailability(from, to);
  const channels = await prisma.channel.findMany({
    where: { active: true, code: 'CHANNEX' },
    include: {
      roomMappings: true,
      rateMappings: { include: { ratePlan: true } },
    },
  });

  const rows: AvailabilityPushRow[] = [];
  const roomFilter = opts?.roomTypeIds?.length ? new Set(opts.roomTypeIds) : null;

  for (const ch of channels) {
    for (const rt of matrix) {
      if (roomFilter && !roomFilter.has(rt.roomTypeId)) continue;
      const roomMapping = ch.roomMappings.find((m) => m.roomTypeId === rt.roomTypeId);
      if (!roomMapping?.otaRoomCode) continue;
      const otaRoomCode = roomMapping.otaRoomCode;

      const rateTargets = rateMappingsForRoom(ch.rateMappings, rt.roomTypeId).map((m) => ({
        ratePlanId: m.ratePlanId,
        ratePlanCode: m.ratePlan.code,
        otaRateCode: m.otaRateCode,
        plan: m.ratePlan,
      }));
      if (rateTargets.length === 0) continue;

      for (const day of rt.days) {
        for (const rate of rateTargets) {
          const night = new Date(day.date);
          const amountRow = rate.ratePlanId
            ? await prisma.roomTypeRate.findFirst({
                where: {
                  roomTypeId: rt.roomTypeId,
                  date: night,
                  ratePlanId: rate.ratePlanId,
                },
                select: {
                  amount: true,
                  minStayArrival: true,
                  minStayThrough: true,
                  maxStay: true,
                  closedToArrival: true,
                  closedToDeparture: true,
                  stopSell: true,
                },
              })
            : await prisma.roomTypeRate.findFirst({
                where: {
                  roomTypeId: rt.roomTypeId,
                  date: night,
                  ratePlan: { type: 'BASE', code: 'BAR' },
                },
                select: {
                  amount: true,
                  minStayArrival: true,
                  minStayThrough: true,
                  maxStay: true,
                  closedToArrival: true,
                  closedToDeparture: true,
                  stopSell: true,
                },
              });
          const sell = amountRow
            ? null
            : await prisma.ratePlanSellVersion.findFirst({
                where: {
                  ratePlanId: rate.ratePlanId,
                  roomTypeId: rt.roomTypeId,
                  effectiveFrom: { lte: night },
                  OR: [{ effectiveTo: null }, { effectiveTo: { gt: night } }],
                },
                orderBy: [{ occupancy: 'asc' }, { effectiveFrom: 'desc' }],
                select: { sellPrice: true },
              });
          let parentAmount: number | null = null;
          if (
            !amountRow &&
            !sell &&
            rate.plan.type === 'DERIVED' &&
            rate.plan.derivedFromId
          ) {
            const parent = await prisma.roomTypeRate.findFirst({
              where: {
                roomTypeId: rt.roomTypeId,
                date: night,
                ratePlanId: rate.plan.derivedFromId,
              },
              select: { amount: true },
            });
            parentAmount = parent?.amount != null ? decimalToNumber(parent.amount) : null;
          }
          const price = resolveMappedRatePrice({
            directAmount: amountRow?.amount != null ? decimalToNumber(amountRow.amount) : null,
            sellVersionAmount: sell ? decimalToNumber(sell.sellPrice) : null,
            plan: {
              type: rate.plan.type,
              pricePerNight: decimalToNumber(rate.plan.pricePerNight),
              adjustmentMode: rate.plan.adjustmentMode,
              adjustmentValue:
                rate.plan.adjustmentValue == null
                  ? null
                  : decimalToNumber(rate.plan.adjustmentValue),
              parentAmount,
            },
          });

          rows.push({
            date: day.date,
            channelCode: ch.code,
            otaRoomCode,
            otaRateCode: rate.otaRateCode,
            ratePlanCode: rate.ratePlanCode,
            available: day.available,
            stopSell: Boolean(day.stopSell || amountRow?.stopSell),
            price,
            minStayArrival: amountRow?.minStayArrival ?? null,
            minStayThrough: amountRow?.minStayThrough ?? null,
            maxStay: amountRow?.maxStay ?? null,
            closedToArrival: Boolean(amountRow?.closedToArrival),
            closedToDeparture: Boolean(amountRow?.closedToDeparture),
          });
        }
      }
    }
  }

  const adapter = await resolveChannelAdapter();
  const result = await adapter.pushAvailability(rows);

  await recordChannelSyncEvent(
    'channel.push',
    { adapter: adapter.code, rowCount: rows.length, from, to },
    result.ok,
    result.ok ? undefined : (result.errors?.join('; ') ?? result.message),
  );

  if (!result.ok) {
    await logSyncError({
      errorMessage: result.errors?.join('; ') ?? `${adapter.code} push failed`,
    });
  }

  return { adapter: adapter.code, ...result, rowCount: rows.length };
}

/** Lightweight fire-and-forget ARI push when policy.channelAutoPushEnabled. */
export async function maybeAutoPushAfterStopSell() {
  const policy = await getHotelPolicy();
  if (!policy.channelAutoPushEnabled) return { skipped: true as const };

  const fromYmd = hotelDateKey();
  const horizon = channelAriHorizon('default', fromYmd);
  const from = bakuCivilUtcDate(horizon.fromYmd);
  const to = bakuCivilUtcDate(horizon.toYmd);
  void pushChannelAvailability(from, to).catch((err) => {
    console.error('channel auto-push after stop-sell failed', err);
  });
  return { skipped: false as const, triggered: true as const };
}

/** Explicit long-horizon ARI push (365 nights), beside the 14-day default. */
export async function pushChannelAvailabilityFullSync() {
  const fromYmd = hotelDateKey();
  const horizon = channelAriHorizon('full', fromYmd);
  return pushChannelAvailability(
    bakuCivilUtcDate(horizon.fromYmd),
    bakuCivilUtcDate(horizon.toYmd),
  );
}

/** Non-blocking hook used after stays and rate edits. Skips when the org is not on Channex. */
export async function runScheduledChannelAriPush(input: AriPushWindow) {
  const adapter = await resolveChannelAdapter();
  if (adapter.code !== 'channex') return { skipped: true as const, reason: 'not_channex' };
  if (!(input.from < input.to)) return { skipped: true as const, reason: 'empty_window' };
  return pushChannelAvailability(input.from, input.to, { roomTypeIds: input.roomTypeIds });
}
