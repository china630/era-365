import { planBuildingServiceChange, type BuildingRoomSnap } from '@/lib/services/building-status-core';

const BUILDING = 'bld-1';

function room(overrides: Partial<BuildingRoomSnap> = {}): BuildingRoomSnap {
  return {
    id: 'room-1',
    roomNumber: '101',
    roomTypeId: 'rt-1',
    inventoryStatus: 'IN_SERVICE',
    hkCondition: 'CLEAN',
    inHouse: false,
    heldByBuildingId: null,
    deleted: false,
    ...overrides,
  };
}

describe('building service cascade', () => {
  it('moves vacant and occupied doors to OOS and keeps in-house cleanliness', () => {
    const plan = planBuildingServiceChange({
      buildingId: BUILDING,
      next: 'OOS',
      reason: 'pipe',
      rooms: [
        room({ id: 'a', roomNumber: '101' }),
        room({ id: 'b', roomNumber: '102', inHouse: true, hkCondition: 'INSPECTED' }),
        room({ id: 'gone', deleted: true }),
      ],
    });
    expect(plan.updates).toEqual([
      expect.objectContaining({
        id: 'a',
        inventoryStatus: 'OOS',
        hkCondition: 'DIRTY',
        heldByBuildingId: BUILDING,
        inventoryReason: 'pipe',
      }),
      expect.objectContaining({
        id: 'b',
        inventoryStatus: 'OOS',
        hkCondition: 'INSPECTED',
        heldByBuildingId: BUILDING,
      }),
    ]);
    expect(plan.occupied.map((row) => row.roomNumber)).toEqual(['102']);
    expect(plan.skippedManual).toEqual([]);
  });

  it('maps product OOD onto room inventory OOO and skips a manual closure', () => {
    const plan = planBuildingServiceChange({
      buildingId: BUILDING,
      next: 'OOO',
      reason: null,
      rooms: [
        room({ id: 'a', roomNumber: '201' }),
        room({ id: 'manual', roomNumber: '202', inventoryStatus: 'OOO', heldByBuildingId: null }),
      ],
    });
    expect(plan.updates.map((row) => row.id)).toEqual(['a']);
    expect(plan.updates[0]).toMatchObject({ inventoryStatus: 'OOO', heldByBuildingId: BUILDING });
    expect(plan.skippedManual).toEqual([{ id: 'manual', roomNumber: '202' }]);
  });

  it('returns only building-held doors to service and leaves a guest stay clean', () => {
    const plan = planBuildingServiceChange({
      buildingId: BUILDING,
      next: 'ACTIVE',
      reason: null,
      rooms: [
        room({ id: 'held', roomNumber: '301', inventoryStatus: 'OOO', heldByBuildingId: BUILDING }),
        room({
          id: 'stay',
          roomNumber: '302',
          inventoryStatus: 'OOS',
          hkCondition: 'CLEAN',
          inHouse: true,
          heldByBuildingId: BUILDING,
        }),
        room({ id: 'manual', roomNumber: '303', inventoryStatus: 'OOO', heldByBuildingId: null }),
        room({ id: 'other', roomNumber: '304', inventoryStatus: 'OOS', heldByBuildingId: 'bld-2' }),
      ],
    });
    expect(plan.updates).toEqual([
      expect.objectContaining({ id: 'held', inventoryStatus: 'IN_SERVICE', hkCondition: 'DIRTY', heldByBuildingId: null }),
      expect.objectContaining({ id: 'stay', inventoryStatus: 'IN_SERVICE', hkCondition: 'CLEAN', heldByBuildingId: null }),
    ]);
    expect(plan.occupied.map((row) => row.roomNumber)).toEqual(['302']);
  });
});
