import { prisma } from '@/lib/prisma';
import type { HotelBuildingServiceStatus } from '@prisma/client';

const buildingSelect = {
  id: true,
  code: true,
  name: true,
  description: true,
  floorsCount: true,
  address: true,
  photoUrl: true,
  sortOrder: true,
  isActive: true,
  serviceStatus: true,
  statusReason: true,
  statusFrom: true,
  statusTo: true,
  createdAt: true,
  updatedAt: true,
} as const;

export type BuildingWrite = {
  code: string;
  name: string;
  description?: string | null;
  floorsCount?: number | null;
  address?: string | null;
  photoUrl?: string | null;
  sortOrder?: number;
  isActive?: boolean;
};

function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}

export async function listBuildings() {
  return prisma.hotelBuilding.findMany({
    orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    select: buildingSelect,
  });
}

export async function getBuilding(id: string) {
  const row = await prisma.hotelBuilding.findUnique({ where: { id }, select: buildingSelect });
  if (!row) throw Object.assign(new Error('Building not found'), { status: 404, code: 'BUILDING_NOT_FOUND' });
  return row;
}

export async function createBuilding(input: BuildingWrite) {
  return prisma.hotelBuilding.create({
    data: {
      code: normalizeCode(input.code),
      name: input.name.trim(),
      description: input.description?.trim() || null,
      floorsCount: input.floorsCount ?? null,
      address: input.address?.trim() || null,
      photoUrl: input.photoUrl?.trim() || null,
      sortOrder: input.sortOrder ?? 0,
      isActive: input.isActive ?? true,
    },
    select: buildingSelect,
  });
}

export async function updateBuilding(id: string, input: Partial<BuildingWrite>) {
  await getBuilding(id);
  return prisma.hotelBuilding.update({
    where: { id },
    data: {
      ...(input.code !== undefined ? { code: normalizeCode(input.code) } : {}),
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
      ...(input.floorsCount !== undefined ? { floorsCount: input.floorsCount } : {}),
      ...(input.address !== undefined ? { address: input.address?.trim() || null } : {}),
      ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl?.trim() || null } : {}),
      ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    select: buildingSelect,
  });
}

/** Retire the building. Doors stay, with the building link cleared by the caller when hard-removed. */
export async function retireBuilding(id: string) {
  await getBuilding(id);
  return prisma.hotelBuilding.update({
    where: { id },
    data: { isActive: false },
    select: buildingSelect,
  });
}

export async function assertBuildingAssignable(id: string | null | undefined) {
  if (!id) return;
  const row = await prisma.hotelBuilding.findUnique({ where: { id }, select: { id: true, isActive: true } });
  if (!row || !row.isActive) {
    throw Object.assign(new Error('Building not found'), { status: 400, code: 'BUILDING_NOT_FOUND' });
  }
}

export function buildingServiceLabel(status: HotelBuildingServiceStatus): status is HotelBuildingServiceStatus {
  return status === 'ACTIVE' || status === 'OOS' || status === 'OOO';
}
