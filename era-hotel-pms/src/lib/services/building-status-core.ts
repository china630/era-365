import { projectLegacyStatus, type RoomHkCondition, type RoomInventoryStatus } from '@/lib/room-state';

/** Product "OOD" is the existing room inventory axis `OOO` (out of order). */
export const BUILDING_SERVICE_STATUSES = ['ACTIVE', 'OOS', 'OOO'] as const;
export type BuildingServiceStatus = (typeof BUILDING_SERVICE_STATUSES)[number];

export type BuildingRoomSnap = {
  id: string;
  roomNumber: string;
  roomTypeId: string;
  inventoryStatus: RoomInventoryStatus;
  hkCondition: RoomHkCondition;
  inHouse: boolean;
  heldByBuildingId: string | null;
  deleted: boolean;
};

export type BuildingRoomUpdate = {
  id: string;
  roomTypeId: string;
  inventoryStatus: RoomInventoryStatus;
  hkCondition: RoomHkCondition;
  inventoryReason: string | null;
  heldByBuildingId: string | null;
  status: ReturnType<typeof projectLegacyStatus>;
};

export type BuildingStatusPlan = {
  updates: BuildingRoomUpdate[];
  /** In-house doors whose inventory still changes. The stay itself is left in place. */
  occupied: Array<{ id: string; roomNumber: string }>;
  /** Already OOS/OOO from housekeeping, not owned by this building. */
  skippedManual: Array<{ id: string; roomNumber: string }>;
};

function write(
  room: BuildingRoomSnap,
  inventory: RoomInventoryStatus,
  hk: RoomHkCondition,
  reason: string | null,
  heldByBuildingId: string | null,
): BuildingRoomUpdate {
  return {
    id: room.id,
    roomTypeId: room.roomTypeId,
    inventoryStatus: inventory,
    hkCondition: hk,
    inventoryReason: reason,
    heldByBuildingId,
    status: projectLegacyStatus(inventory, hk),
  };
}

/**
 * Cascade a building mode onto its doors.
 * Occupied doors keep their cleanliness. Vacant doors go DIRTY, matching setRoomOOO / returnRoomToService.
 * A manual OOS/OOO (no building hold) is not claimed and is not restored.
 */
export function planBuildingServiceChange(input: {
  buildingId: string;
  next: BuildingServiceStatus;
  reason: string | null;
  rooms: BuildingRoomSnap[];
}): BuildingStatusPlan {
  const updates: BuildingRoomUpdate[] = [];
  const occupied: BuildingStatusPlan['occupied'] = [];
  const skippedManual: BuildingStatusPlan['skippedManual'] = [];
  const reason = input.reason?.trim() || null;

  for (const room of input.rooms) {
    if (room.deleted) continue;

    if (input.next === 'ACTIVE') {
      if (room.heldByBuildingId !== input.buildingId) continue;
      const hk: RoomHkCondition = room.inHouse ? room.hkCondition : 'DIRTY';
      updates.push(write(room, 'IN_SERVICE', hk, null, null));
      if (room.inHouse) occupied.push({ id: room.id, roomNumber: room.roomNumber });
      continue;
    }

    const manualHold =
      room.inventoryStatus !== 'IN_SERVICE' && room.heldByBuildingId == null;
    if (manualHold) {
      skippedManual.push({ id: room.id, roomNumber: room.roomNumber });
      continue;
    }
    if (room.inventoryStatus === input.next && room.heldByBuildingId === input.buildingId) {
      continue;
    }
    const hk: RoomHkCondition = room.inHouse ? room.hkCondition : 'DIRTY';
    updates.push(write(room, input.next, hk, reason, input.buildingId));
    if (room.inHouse) occupied.push({ id: room.id, roomNumber: room.roomNumber });
  }

  return { updates, occupied, skippedManual };
}
