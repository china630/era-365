import { todayBakuYmd } from '@era/satellite-kit/time';
import { addHotelDays } from '@/lib/hotel-calendar';
import { prisma } from '@/lib/prisma';
import { requestOrganizationId } from '@/lib/request-organization';
import { toDecimal, decimalToNumber } from '@/lib/decimal';
import { logSyncError } from '@/lib/services/channel.service';
import { scheduleChannelAriPush } from '@/lib/channel/channel-ari-hooks';
import type { OtaReservationPayload, OtaRoomStay } from '@/lib/channel/adapters/types';

/** Room 0 keeps the OTA id. Further rooms use a stable suffix so none are dropped. */
export function otaStayExternalRef(externalReservationId: string, index: number): string {
  return index <= 0 ? externalReservationId : `${externalReservationId}#${index}`;
}

export function otaRevisionDecision(input: {
  existingStatus?: string | null;
  existingRevisionAt?: Date | null;
  incomingEvent: OtaReservationPayload['event'];
  incomingRevisionAt?: string | null;
}): 'apply' | 'ignore_stale' {
  const incoming = input.incomingRevisionAt ? Date.parse(input.incomingRevisionAt) : NaN;
  const hasIncoming = Number.isFinite(incoming);
  const existingMs = input.existingRevisionAt?.getTime();
  if (existingMs != null && hasIncoming && incoming <= existingMs) return 'ignore_stale';
  const cancelled = input.existingStatus === 'CANCELLED';
  if (cancelled && input.incomingEvent !== 'cancel' && !hasIncoming) return 'ignore_stale';
  return 'apply';
}

function revisionStamp(payload: OtaReservationPayload): { otaRevisionId?: string; otaRevisionAt?: Date } {
  const stamp: { otaRevisionId?: string; otaRevisionAt?: Date } = {};
  if (payload.revisionId?.trim()) stamp.otaRevisionId = payload.revisionId.trim();
  if (payload.revisionAt) {
    const ms = Date.parse(payload.revisionAt);
    if (Number.isFinite(ms)) stamp.otaRevisionAt = new Date(ms);
  }
  return stamp;
}

function staysFromPayload(payload: OtaReservationPayload): OtaRoomStay[] {
  if (payload.rooms && payload.rooms.length > 0) return payload.rooms;
  return [
    {
      otaRoomCode: payload.otaRoomCode,
      otaRateCode: payload.otaRateCode,
      checkInDate: payload.checkInDate,
      checkOutDate: payload.checkOutDate,
      adults: payload.adults,
      children: payload.children,
      totalAmount: payload.totalAmount,
    },
  ];
}

async function resolveRoomTypeId(channelCode: string, otaRoomCode: string) {
  const channel = await prisma.channel.findFirst({
    where: { code: channelCode.toUpperCase() === 'CHANNEX' ? 'CHANNEX' : channelCode, active: true },
    include: { roomMappings: true },
  });
  if (channel) {
    const mapped = channel.roomMappings.find((m) => m.otaRoomCode === otaRoomCode);
    if (mapped) return mapped.roomTypeId;
  }

  const failClosed = channelCode.toUpperCase() === 'CHANNEX';
  if (failClosed) {
    throw new Error(`Unmapped Channex room_type_id ${otaRoomCode}`);
  }

  const fallback = await prisma.roomType.findFirst({
    where: { code: otaRoomCode, active: true },
  });
  if (fallback) return fallback.id;

  throw new Error(`Unmapped OTA room code ${otaRoomCode} for channel ${channelCode}`);
}

async function resolveRatePlanId(channelCode: string, otaRateCode?: string) {
  const channel = await prisma.channel.findFirst({
    where: { code: channelCode.toUpperCase() === 'CHANNEX' ? 'CHANNEX' : channelCode },
    include: { rateMappings: true },
  });
  if (channel && otaRateCode) {
    const mapped = channel.rateMappings.find((m) => m.otaRateCode === otaRateCode);
    if (mapped) return mapped.ratePlanId;
  }

  const failClosed = channelCode.toUpperCase() === 'CHANNEX';
  if (failClosed) {
    throw new Error(`Unmapped Channex rate_plan_id ${otaRateCode ?? '(missing)'}`);
  }

  const bar = await prisma.ratePlan.findFirst({
    where: { active: true, type: 'BASE' },
    orderBy: { code: 'asc' },
  });
  if (bar) return bar.id;

  throw new Error(`Unmapped OTA rate code for channel ${channelCode}`);
}

async function resolveSourceId(channelCode: string) {
  const code = channelCode.toUpperCase();
  const existing = await prisma.bookingSource.findFirst({ where: { code } });
  if (existing) return existing.id;
  const created = await prisma.bookingSource.create({
    data: { code, name: channelCode },
  });
  return created.id;
}

async function upsertGuest(payload: OtaReservationPayload) {
  const externalRef =
    payload.guest.externalGuestId ??
    `ota:${payload.channelCode}:${payload.guest.fullName.replace(/\s+/g, '-').slice(0, 40)}`;

  const existing = await prisma.guest.findFirst({ where: { externalRef } });
  if (existing) {
    return prisma.guest.update({
      where: { id: existing.id },
      data: {
        fullName: payload.guest.fullName,
        email: payload.guest.email,
        phone: payload.guest.phone,
      },
    });
  }

  return prisma.guest.create({
    data: {
      organizationId: requestOrganizationId(),
      externalRef,
      fullName: payload.guest.fullName,
      email: payload.guest.email,
      phone: payload.guest.phone,
    },
  });
}

async function cancelStay(
  id: string,
  payload: OtaReservationPayload,
) {
  await prisma.reservation.update({
    where: { id },
    data: { status: 'CANCELLED', ...revisionStamp(payload) },
  });
}

async function cancelExtraRooms(externalReservationId: string, keep: number) {
  for (let i = keep; i < keep + 20; i++) {
    const extra = await prisma.reservation.findFirst({
      where: { externalRef: otaStayExternalRef(externalReservationId, i) },
    });
    if (!extra) break;
    if (extra.status !== 'CANCELLED') {
      await prisma.reservation.update({
        where: { id: extra.id },
        data: { status: 'CANCELLED' },
      });
    }
  }
}

function scheduleOtaAri(
  stays: Array<{ roomTypeId: string; checkInDate: Date; checkOutDate: Date }>,
) {
  if (!stays.length) return;
  const from = stays.reduce((min, s) => (s.checkInDate < min ? s.checkInDate : min), stays[0].checkInDate);
  const to = stays.reduce((max, s) => (s.checkOutDate > max ? s.checkOutDate : max), stays[0].checkOutDate);
  if (!(from < to)) return;
  scheduleChannelAriPush({
    from,
    to,
    roomTypeIds: [...new Set(stays.map((s) => s.roomTypeId))],
  });
}

export async function upsertOtaReservation(payload: OtaReservationPayload) {
  const rooms = staysFromPayload(payload);
  const primary = await prisma.reservation.findFirst({
    where: { externalRef: payload.externalReservationId },
  });
  const decision = otaRevisionDecision({
    existingStatus: primary?.status ?? null,
    existingRevisionAt: primary?.otaRevisionAt ?? null,
    incomingEvent: payload.event,
    incomingRevisionAt: payload.revisionAt ?? null,
  });
  if (primary && decision === 'ignore_stale') {
    return { action: 'ignored_stale' as const, reservationId: primary.id };
  }

  if (payload.event === 'cancel') {
    if (!primary) {
      await logSyncError({
        otaReference: payload.externalReservationId,
        errorMessage: 'Cancel received for unknown OTA reservation',
      });
      return { action: 'cancel_missing' as const };
    }
    await cancelStay(primary.id, payload);
    await cancelExtraRooms(payload.externalReservationId, 1);
    scheduleOtaAri([
      {
        roomTypeId: primary.roomTypeId,
        checkInDate: primary.checkInDate,
        checkOutDate: primary.checkOutDate,
      },
    ]);
    return { action: 'cancelled' as const, reservationId: primary.id };
  }

  const resolvedRooms: Array<{
    room: OtaRoomStay;
    externalRef: string;
    roomTypeId: string;
    ratePlanId: string;
    checkInDate: Date;
    checkOutDate: Date;
  }> = [];
  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    resolvedRooms.push({
      room,
      externalRef: otaStayExternalRef(payload.externalReservationId, i),
      roomTypeId: await resolveRoomTypeId(payload.channelCode, room.otaRoomCode || payload.otaRoomCode),
      ratePlanId: await resolveRatePlanId(payload.channelCode, room.otaRateCode ?? payload.otaRateCode),
      checkInDate: new Date(room.checkInDate || payload.checkInDate),
      checkOutDate: new Date(room.checkOutDate || payload.checkOutDate),
    });
  }

  const sourceId = await resolveSourceId(payload.channelCode);
  const guest = await upsertGuest(payload);
  const stamp = revisionStamp(payload);
  const touched: Array<{ roomTypeId: string; checkInDate: Date; checkOutDate: Date }> = [];
  let first: { action: 'created' | 'updated'; reservationId: string } | null = null;

  for (let i = 0; i < resolvedRooms.length; i++) {
    const { room, externalRef, roomTypeId, ratePlanId, checkInDate, checkOutDate } = resolvedRooms[i];
    const roomAmount = room.totalAmount ?? (rooms.length === 1 ? payload.totalAmount : undefined);
    const existing =
      i === 0
        ? primary
        : await prisma.reservation.findFirst({ where: { externalRef } });

    if (existing && otaRevisionDecision({
      existingStatus: existing.status,
      existingRevisionAt: existing.otaRevisionAt,
      incomingEvent: payload.event,
      incomingRevisionAt: payload.revisionAt ?? null,
    }) === 'ignore_stale') {
      continue;
    }

    if (existing) {
      const totalAmount = roomAmount ?? decimalToNumber(existing.totalAmount);
      const updated = await prisma.reservation.update({
        where: { id: existing.id },
        data: {
          roomTypeId,
          ratePlanId,
          sourceId,
          guestId: guest.id,
          checkInDate,
          checkOutDate,
          adults: room.adults ?? payload.adults ?? existing.adults,
          children11_6: room.children ?? payload.children ?? existing.children11_6,
          totalAmount: toDecimal(totalAmount || decimalToNumber(existing.totalAmount)),
          shareEligible: false,
          shareGender: null,
          shareBedIndex: null,
          status: 'CONFIRMED',
          ...stamp,
        },
      });
      if (existing.ratePlanId !== ratePlanId) {
        const { retariffStaySlices } = await import('@/lib/services/stay-slice.service');
        await retariffStaySlices({
          reservationId: updated.id,
          previousRatePlanId: existing.ratePlanId,
          nextRatePlanId: ratePlanId,
        });
      }
      if (!first) first = { action: 'updated', reservationId: updated.id };
    } else {
      const created = await prisma.reservation.create({
        data: {
          organizationId: requestOrganizationId(),
          externalRef,
          roomTypeId,
          ratePlanId,
          sourceId,
          guestId: guest.id,
          checkInDate,
          checkOutDate,
          adults: room.adults ?? payload.adults ?? 1,
          children11_6: room.children ?? payload.children ?? 0,
          paymentMethod: payload.paymentMethod ?? 'COMPANY_ACCOUNT',
          totalAmount: toDecimal(roomAmount ?? 0),
          shareEligible: false,
          status: 'CONFIRMED',
          ...stamp,
        },
      });
      if (!first) first = { action: 'created', reservationId: created.id };
    }
    touched.push({ roomTypeId, checkInDate, checkOutDate });
  }

  await cancelExtraRooms(payload.externalReservationId, rooms.length);
  scheduleOtaAri(touched);
  return first ?? { action: 'ignored_stale' as const, reservationId: primary?.id };
}

/** Map generic webhook body to normalized OTA payload. */
export function normalizeOtaWebhookBody(
  channel: string,
  body: Record<string, unknown>,
): OtaReservationPayload {
  const eventRaw = String(body.event ?? 'create').toLowerCase();
  const event =
    eventRaw.includes('cancel') ? 'cancel' : eventRaw.includes('modify') ? 'modify' : 'create';

  const payload = (body.payload ?? body) as Record<string, unknown>;
  const guest = (payload.guest ?? {}) as Record<string, unknown>;

  return {
    externalReservationId: String(
      body.externalReservationId ?? payload.externalReservationId ?? payload.id ?? '',
    ),
    event,
    channelCode: channel,
    guest: {
      externalGuestId: guest.externalGuestId ? String(guest.externalGuestId) : undefined,
      fullName: String(guest.fullName ?? guest.name ?? 'OTA Guest'),
      email: guest.email ? String(guest.email) : undefined,
      phone: guest.phone ? String(guest.phone) : undefined,
    },
    checkInDate: String(payload.checkInDate ?? payload.checkIn ?? todayBakuYmd()),
    checkOutDate: String(
      payload.checkOutDate ?? payload.checkOut ?? addHotelDays(todayBakuYmd(), 1),
    ),
    otaRoomCode: String(payload.otaRoomCode ?? payload.roomTypeCode ?? 'STD'),
    otaRateCode: payload.otaRateCode ? String(payload.otaRateCode) : undefined,
    adults: payload.adults != null ? Number(payload.adults) : undefined,
    children: payload.children != null ? Number(payload.children) : undefined,
    totalAmount: payload.totalAmount != null ? Number(payload.totalAmount) : undefined,
    currency: payload.currency ? String(payload.currency) : 'AZN',
  };
}
