import { prisma } from '@/lib/prisma';
import { parseHotelNoon } from '@/lib/hotel-calendar';
import { getRoomTypeAvailabilityMatrix } from '@/lib/services/room-type-availability.service';
import { listRateRestrictionMatrix } from '@/lib/services/rate-restrictions.service';
import { OpenApiError } from './errors';

function productStatus(status: string): string {
  return status === 'OOO' ? 'OOD' : status;
}

function parseJson(value: string | null): unknown {
  if (!value) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function assertYmd(value: string, name: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new OpenApiError(400, 'OPEN_API_DATE', `${name} must be YYYY-MM-DD`);
  }
}

export async function listOpenBuildings() {
  const rows = await prisma.hotelBuilding.findMany({ orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }] });
  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    floorsCount: row.floorsCount,
    isActive: row.isActive,
    serviceStatus: row.serviceStatus,
    productStatus: productStatus(row.serviceStatus),
    statusReason: row.statusReason,
    statusFrom: row.statusFrom,
    statusTo: row.statusTo,
  }));
}

export async function listOpenRooms() {
  const rows = await prisma.room.findMany({
    where: { deleted: false },
    orderBy: { roomNumber: 'asc' },
    take: 500,
    include: {
      roomType: {
        select: {
          id: true,
          code: true,
          name: true,
          amenitiesJson: true,
          description: true,
          buildingId: true,
        },
      },
      building: { select: { id: true, code: true, name: true, serviceStatus: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    roomNumber: row.roomNumber,
    floor: row.floor,
    status: row.status,
    hkCondition: row.hkCondition,
    inventoryStatus: row.inventoryStatus,
    productStatus: productStatus(row.inventoryStatus),
    amenities: parseJson(row.amenitiesJson),
    building: row.building
      ? {
          id: row.building.id,
          code: row.building.code,
          name: row.building.name,
          serviceStatus: row.building.serviceStatus,
          productStatus: productStatus(row.building.serviceStatus),
        }
      : null,
    roomType: {
      id: row.roomType.id,
      code: row.roomType.code,
      name: row.roomType.name,
      description: row.roomType.description,
      amenities: parseJson(row.roomType.amenitiesJson),
    },
  }));
}

export async function readOpenAvailability(from: string, to: string) {
  assertYmd(from, 'from');
  assertYmd(to, 'to');
  const start = parseHotelNoon(from);
  const end = parseHotelNoon(to);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    throw new OpenApiError(400, 'OPEN_API_DATE', 'to must be after from');
  }
  const nights = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  if (nights < 1 || nights > 31) {
    throw new OpenApiError(400, 'OPEN_API_RANGE', 'Date window must be 1 to 31 nights');
  }
  const [availability, restrictions] = await Promise.all([
    getRoomTypeAvailabilityMatrix(start, end),
    listRateRestrictionMatrix({ from, to }),
  ]);
  return {
    from,
    to,
    availability,
    restrictions: restrictions.cells,
  };
}

const reservationInclude = {
  room: { select: { id: true, roomNumber: true, floor: true } },
  roomType: { select: { id: true, code: true, name: true } },
  guest: { select: { id: true, fullName: true, firstName: true, lastName: true } },
} as const;

function toOpenReservation(row: {
  id: string;
  status: string;
  checkInDate: Date;
  checkOutDate: Date;
  adults: number;
  roomId: string | null;
  room: { id: string; roomNumber: string; floor: number } | null;
  roomType: { id: string; code: string; name: string };
  guest: { id: string; fullName: string; firstName: string | null; lastName: string | null };
}) {
  return {
    id: row.id,
    status: row.status,
    checkInDate: row.checkInDate,
    checkOutDate: row.checkOutDate,
    adults: row.adults,
    roomId: row.roomId,
    roomNumber: row.room?.roomNumber ?? null,
    floor: row.room?.floor ?? null,
    roomType: row.roomType,
    guest: {
      id: row.guest.id,
      fullName: row.guest.fullName,
      firstName: row.guest.firstName,
      lastName: row.guest.lastName,
    },
  };
}

export async function listOpenReservations(query: {
  status?: string;
  from?: string;
  to?: string;
  roomNumber?: string;
  limit?: number;
}) {
  const limit = Math.min(Math.max(query.limit ?? 50, 1), 100);
  if (query.from) assertYmd(query.from, 'from');
  if (query.to) assertYmd(query.to, 'to');
  const rows = await prisma.reservation.findMany({
    where: {
      ...(query.status ? { status: query.status as never } : {}),
      ...(query.roomNumber ? { room: { roomNumber: query.roomNumber } } : {}),
      ...(query.to ? { checkInDate: { lt: parseHotelNoon(query.to) } } : {}),
      ...(query.from ? { checkOutDate: { gt: parseHotelNoon(query.from) } } : {}),
    },
    include: reservationInclude,
    orderBy: { checkInDate: 'asc' },
    take: limit,
  });
  return rows.map(toOpenReservation);
}

export async function getOpenReservation(id: string) {
  const row = await prisma.reservation.findFirst({ where: { id }, include: reservationInclude });
  if (!row) throw new OpenApiError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found');
  return toOpenReservation(row);
}

const KEYCARD_ACTIONS = ['ISSUE', 'REVOKE', 'RECODE'] as const;
const KEYCARD_STATUSES = ['ACCEPTED', 'FAILED'] as const;

export async function recordKeycardAck(input: {
  reservationId: string;
  action: string;
  status: string;
  roomNumber?: string | null;
  vendor?: string | null;
  vendorRef?: string | null;
  message?: string | null;
  clientEventId?: string | null;
}) {
  if (!(KEYCARD_ACTIONS as readonly string[]).includes(input.action)) {
    throw new OpenApiError(400, 'KEYCARD_ACTION', 'action must be ISSUE, REVOKE, or RECODE');
  }
  if (!(KEYCARD_STATUSES as readonly string[]).includes(input.status)) {
    throw new OpenApiError(400, 'KEYCARD_STATUS', 'status must be ACCEPTED or FAILED');
  }
  const reservation = await prisma.reservation.findFirst({
    where: { id: input.reservationId },
    select: { id: true, room: { select: { roomNumber: true } } },
  });
  if (!reservation) throw new OpenApiError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found');
  const clientEventId = input.clientEventId?.trim() || null;
  if (clientEventId) {
    const existing = await prisma.hotelKeycardAck.findFirst({
      where: { clientEventId },
    });
    if (existing) {
      return { id: existing.id, reservationId: existing.reservationId, duplicate: true, createdAt: existing.createdAt };
    }
  }
  try {
    const row = await prisma.hotelKeycardAck.create({
      data: {
        reservationId: reservation.id,
        roomNumber: input.roomNumber?.trim() || reservation.room?.roomNumber || null,
        action: input.action,
        status: input.status,
        vendor: input.vendor?.trim() || null,
        vendorRef: input.vendorRef?.trim() || null,
        message: input.message?.trim() || null,
        clientEventId,
      },
    });
    return { id: row.id, reservationId: row.reservationId, duplicate: false, createdAt: row.createdAt };
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
    if (code === 'P2002' && clientEventId) {
      const existing = await prisma.hotelKeycardAck.findFirst({ where: { clientEventId } });
      if (existing) {
        return { id: existing.id, reservationId: existing.reservationId, duplicate: true, createdAt: existing.createdAt };
      }
    }
    throw err;
  }
}

export async function listKeycardAcks(reservationId: string) {
  if (!reservationId.trim()) {
    throw new OpenApiError(400, 'RESERVATION_ID', 'reservationId is required');
  }
  const reservation = await prisma.reservation.findFirst({ where: { id: reservationId }, select: { id: true } });
  if (!reservation) throw new OpenApiError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found');
  return prisma.hotelKeycardAck.findMany({
    where: { reservationId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}
