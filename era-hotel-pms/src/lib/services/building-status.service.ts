import { bakuCivilUtcDate, todayBakuYmd } from '@era/satellite-kit/time';
import type { HotelBuildingServiceStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { addHotelDays, parseHotelNoon } from '@/lib/hotel-calendar';
import { scheduleChannelAriPush } from '@/lib/channel/channel-ari-hooks';
import {
  planBuildingServiceChange,
  type BuildingServiceStatus,
} from '@/lib/services/building-status-core';

export type BuildingStatusInput = {
  serviceStatus: BuildingServiceStatus;
  statusReason?: string | null;
  statusFrom?: string | null;
  statusTo?: string | null;
};

function civilDate(ymd: string): Date {
  return bakuCivilUtcDate(ymd);
}

function assertWindow(from: string | null, to: string | null) {
  if (from && to && to < from) {
    throw Object.assign(new Error('Status end is before the start'), {
      status: 400,
      code: 'BUILDING_STATUS_WINDOW',
    });
  }
}

export async function setBuildingServiceStatus(buildingId: string, input: BuildingStatusInput) {
  const building = await prisma.hotelBuilding.findUnique({ where: { id: buildingId } });
  if (!building) {
    throw Object.assign(new Error('Building not found'), { status: 404, code: 'BUILDING_NOT_FOUND' });
  }
  const statusFrom = input.statusFrom?.trim() || null;
  const statusTo = input.statusTo?.trim() || null;
  assertWindow(statusFrom, statusTo);
  const reason = input.statusReason?.trim() || null;

  const rooms = await prisma.room.findMany({
    where: { buildingId },
    select: {
      id: true,
      roomNumber: true,
      roomTypeId: true,
      inventoryStatus: true,
      hkCondition: true,
      heldByBuildingId: true,
      deleted: true,
      reservations: {
        where: { status: 'IN_HOUSE' },
        select: { id: true },
        take: 1,
      },
    },
  });

  const plan = planBuildingServiceChange({
    buildingId,
    next: input.serviceStatus,
    reason,
    rooms: rooms.map((room) => ({
      id: room.id,
      roomNumber: room.roomNumber,
      roomTypeId: room.roomTypeId,
      inventoryStatus: room.inventoryStatus,
      hkCondition: room.hkCondition,
      inHouse: room.reservations.length > 0,
      heldByBuildingId: room.heldByBuildingId,
      deleted: room.deleted,
    })),
  });

  const today = todayBakuYmd();
  const closureStart = civilDate(statusFrom || today);
  const closureEnd = statusTo ? civilDate(statusTo) : null;

  await prisma.$transaction(async (tx) => {
    await tx.hotelBuilding.update({
      where: { id: buildingId },
      data: {
        serviceStatus: input.serviceStatus as HotelBuildingServiceStatus,
        statusReason: input.serviceStatus === 'ACTIVE' ? null : reason,
        statusFrom: input.serviceStatus === 'ACTIVE' ? null : closureStart,
        statusTo: input.serviceStatus === 'ACTIVE' ? null : closureEnd,
      },
    });

    for (const update of plan.updates) {
      await tx.room.update({
        where: { id: update.id },
        data: {
          inventoryStatus: update.inventoryStatus,
          hkCondition: update.hkCondition,
          inventoryReason: update.inventoryReason,
          heldByBuildingId: update.heldByBuildingId,
          status: update.status,
        },
      });
      if (input.serviceStatus === 'ACTIVE') {
        await tx.roomClosure.updateMany({
          where: { roomId: update.id, OR: [{ endDate: null }, { endDate: { gt: civilDate(today) } }] },
          data: { endDate: civilDate(today) },
        });
      } else {
        await tx.roomClosure.updateMany({
          where: { roomId: update.id, endDate: null },
          data: { endDate: closureStart },
        });
        await tx.roomClosure.create({
          data: {
            roomId: update.id,
            startDate: closureStart,
            endDate: closureEnd,
            reason: reason ?? `${input.serviceStatus} building ${building.code}`,
          },
        });
        await tx.housekeepingTask.create({
          data: {
            roomId: update.id,
            status: 'PENDING',
            jobType: 'OTHER',
            notes: reason ?? `${input.serviceStatus} building ${building.code}`,
          },
        });
      }
    }
  });

  const roomTypeIds = [
    ...new Set(rooms.filter((room) => !room.deleted).map((room) => room.roomTypeId)),
  ];
  if (roomTypeIds.length) {
    const horizon = statusTo && statusTo > today ? statusTo : addHotelDays(today, 14);
    scheduleChannelAriPush({
      from: parseHotelNoon(today),
      to: parseHotelNoon(horizon),
      roomTypeIds,
    });
  }

  const saved = await prisma.hotelBuilding.findUnique({ where: { id: buildingId } });
  if (saved && saved.serviceStatus !== building.serviceStatus) {
    const { notifyHotelWebhook } = await import('@/lib/open-api/notify');
    await notifyHotelWebhook('building.status_changed', saved.id, {
      buildingId: saved.id,
      code: saved.code,
      name: saved.name,
      serviceStatus: saved.serviceStatus,
      productStatus: saved.serviceStatus === 'OOO' ? 'OOD' : saved.serviceStatus,
      previousServiceStatus: building.serviceStatus,
    });
  }
  return {
    building: saved,
    updatedRooms: plan.updates.length,
    occupied: plan.occupied,
    skippedManual: plan.skippedManual,
  };
}
