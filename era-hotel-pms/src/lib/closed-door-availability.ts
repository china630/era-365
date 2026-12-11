/** Doors taken off sale (OOS or OOO) that are not holding an in-house stay. */

export type ClosedDoorRow = {
  roomTypeId: string;
  inventoryStatus: string;
  inHouse: boolean;
};

export function vacantClosedByRoomType(rooms: ClosedDoorRow[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const room of rooms) {
    if (room.inHouse) continue;
    if (room.inventoryStatus !== 'OOO' && room.inventoryStatus !== 'OOS') continue;
    counts.set(room.roomTypeId, (counts.get(room.roomTypeId) ?? 0) + 1);
  }
  return counts;
}

/** Quota left minus vacant closed doors. In-house guests on a closed door stay inside `available`. */
export function capAvailabilityByClosedDoors(available: number, closedVacantDoors: number): number {
  const closed = Number.isFinite(closedVacantDoors) ? Math.max(0, Math.floor(closedVacantDoors)) : 0;
  return Math.max(0, available - closed);
}
