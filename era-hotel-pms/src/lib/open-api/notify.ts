import { keycardActionFor, type HotelWebhookEvent } from './catalogue';
import { enqueueHotelWebhook } from './publish';

type StayRow = {
  id: string;
  status?: string | null;
  roomId?: string | null;
  guestId?: string | null;
  checkInDate?: Date | string | null;
  checkOutDate?: Date | string | null;
  room?: { roomNumber?: string | null } | null;
  guest?: { id?: string; fullName?: string | null; firstName?: string | null; lastName?: string | null } | null;
};

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return value;
}

export function reservationEventPayload(
  event: HotelWebhookEvent,
  row: StayRow,
  extra?: Record<string, unknown>,
): Record<string, unknown> {
  return {
    reservationId: row.id,
    status: row.status ?? null,
    roomId: row.roomId ?? null,
    roomNumber: row.room?.roomNumber ?? null,
    checkInDate: iso(row.checkInDate),
    checkOutDate: iso(row.checkOutDate),
    guest: {
      id: row.guest?.id ?? row.guestId ?? null,
      fullName: row.guest?.fullName ?? null,
      firstName: row.guest?.firstName ?? null,
      lastName: row.guest?.lastName ?? null,
    },
    keycardAction: keycardActionFor(event),
    ...extra,
  };
}

export function roomStatusPayload(room: {
  id: string;
  roomNumber: string;
  status: string;
  inventoryStatus: string;
  hkCondition?: string | null;
  buildingId?: string | null;
}): Record<string, unknown> {
  return {
    roomId: room.id,
    roomNumber: room.roomNumber,
    status: room.status,
    inventoryStatus: room.inventoryStatus,
    productStatus: room.inventoryStatus === 'OOO' ? 'OOD' : room.inventoryStatus,
    hkCondition: room.hkCondition ?? null,
    buildingId: room.buildingId ?? null,
  };
}

/** Best-effort outbox write. A stay or room save still commits when this fails. */
export async function notifyHotelWebhook(
  eventType: HotelWebhookEvent,
  subjectId: string,
  payload: Record<string, unknown>,
): Promise<void> {
  await enqueueHotelWebhook({ eventType, subjectId, payload });
}
