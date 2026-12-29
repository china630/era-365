import type { Prisma } from "@prisma/client";
import {
  allocateGridPositions,
  formatTableCodeNumber,
  inferPrimaryAutonumberFamily,
  inferTableCodePadWidth,
  isTableCodeSlotTaken,
  maxNumericInFamily,
  nextFreeTableCode,
  parseTableNumericSuffix,
  POS_TABLE_DEFAULT_SIZE,
  tableCodeFamily,
} from "@/lib/pos-table-code";
import { isPosTableOutletCodeConflict } from "@/lib/pos-table-errors";
import { prisma } from "@/lib/prisma";

const tableListSelect = {
  id: true,
  code: true,
  name: true,
  seats: true,
  zone: true,
  hallId: true,
  hall: { select: { id: true, name: true, sortOrder: true } },
  status: true,
  outletId: true,
  currentTicketId: true,
} as const;

export function listPosTablesForFloor(outletId?: string) {
  return prisma.posTable.findMany({
    where: outletId ? { outletId } : undefined,
    orderBy: { code: "asc" },
    select: tableListSelect,
  });
}

export async function listOutletFloorStats() {
  const [tables, tickets, shifts] = await Promise.all([
    prisma.posTable.findMany({
      select: { outletId: true, status: true, currentTicketId: true },
    }),
    prisma.ticket.findMany({
      where: { status: { in: ["OPEN", "HELD"] } },
      select: { outletId: true, tableId: true, totalAzn: true },
    }),
    prisma.posShift.findMany({
      where: { status: "OPEN" },
      select: { outletId: true },
    }),
  ]);
  const openShift = new Set(shifts.map((row) => row.outletId));
  const stats = new Map<
    string,
    { shiftOpen: boolean; openTables: number; openTotalAzn: number }
  >();
  for (const table of tables) {
    const row = stats.get(table.outletId) ?? {
      shiftOpen: openShift.has(table.outletId),
      openTables: 0,
      openTotalAzn: 0,
    };
    if (table.status === "OCCUPIED" || table.currentTicketId) row.openTables += 1;
    stats.set(table.outletId, row);
  }
  for (const ticket of tickets) {
    const row = stats.get(ticket.outletId) ?? {
      shiftOpen: openShift.has(ticket.outletId),
      openTables: 0,
      openTotalAzn: 0,
    };
    row.openTotalAzn += Number(ticket.totalAzn) || 0;
    stats.set(ticket.outletId, row);
  }
  for (const outletId of openShift) {
    if (!stats.has(outletId)) {
      stats.set(outletId, { shiftOpen: true, openTables: 0, openTotalAzn: 0 });
    }
  }
  return stats;
}

export function listOpenHeldTicketsWithTables(outletId?: string) {
  return prisma.ticket.findMany({
    where: {
      status: { in: ["OPEN", "HELD"] },
      tableId: { not: null },
      ...(outletId ? { outletId } : {}),
    },
    select: {
      id: true,
      organizationId: true,
      tableId: true,
      status: true,
      totalAzn: true,
      openedAt: true,
      waiterLabel: true,
      openedByName: true,
      covers: true,
    },
  });
}

export function findPosHallInOutlet(hallId: string, outletId: string) {
  return prisma.posHall.findFirst({ where: { id: hallId, outletId } });
}

export function listPosTableCodesForOutlet(outletId: string) {
  return prisma.posTable.findMany({
    where: { outletId },
    select: { code: true },
  });
}

export function listPosTableLayoutsForHall(outletId: string, hallId: string | null) {
  return prisma.posTable.findMany({
    where: { outletId, hallId },
    select: { posX: true, posY: true, width: true, height: true },
  });
}

/** Typed/manual table code: duplicate only on exact string (after trim). */
export function outletPosTableCodesConflict(existingCodes: string[], candidate: string): boolean {
  const want = candidate.trim();
  return existingCodes.some((code) => code.trim() === want);
}

export async function findPosTableByOutletAndCode(outletId: string, code: string) {
  return prisma.posTable.findFirst({ where: { outletId, code } });
}

export async function resolvePosTableCreateFields(
  outletId: string,
  input: { code?: string; name?: string; startFrom?: number },
): Promise<{ code: string; name: string }> {
  const rows = await listPosTableCodesForOutlet(outletId);
  const codes = rows.map((r) => r.code);
  const trimmedCode = input.code?.trim() ?? "";
  const code =
    trimmedCode.length > 0
      ? trimmedCode
      : nextFreeTableCode(codes, { startFrom: input.startFrom });
  const trimmedName = input.name?.trim() ?? "";
  const name = trimmedName.length > 0 ? trimmedName : code;
  return { code, name };
}

export async function createPosTable(data: {
  organizationId: string;
  outletId: string;
  code: string;
  name: string;
  seats: number;
  zone: string | null;
  hallId: string | null;
  posX?: number;
  posY?: number;
}) {
  try {
    return await prisma.posTable.create({
      data: {
        organizationId: data.organizationId,
        outletId: data.outletId,
        code: data.code,
        name: data.name,
        seats: data.seats,
        zone: data.zone,
        hallId: data.hallId,
        ...(data.posX !== undefined ? { posX: data.posX } : {}),
        ...(data.posY !== undefined ? { posY: data.posY } : {}),
      },
    });
  } catch (err) {
    if (isPosTableOutletCodeConflict(err)) {
      const dup = new Error(`Table code ${data.code} already exists`);
      (dup as Error & { code: string }).code = "TABLE_DUPLICATE";
      throw dup;
    }
    throw err;
  }
}

export type BulkCreatePosTablesResult = {
  created: Array<{ id: string; code: string; name: string }>;
  skipped: string[];
};

export async function bulkCreatePosTables(params: {
  organizationId: string;
  outletId: string;
  count: number;
  startNumber: number;
  seats: number;
  hallId: string | null;
}): Promise<BulkCreatePosTablesResult> {
  const { organizationId, outletId, count, seats, hallId } = params;
  if (count < 1 || count > 200) {
    throw new Error("Invalid bulk count");
  }

  const codeRows = await listPosTableCodesForOutlet(outletId);
  const existingCodes = codeRows.map((r) => r.code);
  const family = inferPrimaryAutonumberFamily(existingCodes);
  const padWidth = inferTableCodePadWidth(
    existingCodes.filter((c) => tableCodeFamilyFilter(c, family)),
    family,
  );
  const layoutRows = await listPosTableLayoutsForHall(outletId, hallId);
  const layoutBoxes = layoutRows.map((row) => ({
    posX: row.posX,
    posY: row.posY,
    width: row.width ?? POS_TABLE_DEFAULT_SIZE.width,
    height: row.height ?? POS_TABLE_DEFAULT_SIZE.height,
  }));
  const gridSlots = allocateGridPositions(layoutBoxes, count);

  const toCreate: Array<{
    code: string;
    name: string;
    posX: number;
    posY: number;
  }> = [];
  const skipped: string[] = [];

  const reservedCodes = [...existingCodes];
  let n = params.startNumber;
  const guardMax = params.startNumber + count + existingCodes.length + 500;
  while (toCreate.length < count && n < guardMax) {
    const candidate = formatTableCodeNumber(n, family, padWidth);
    n += 1;
    if (isTableCodeSlotTaken(reservedCodes, candidate)) {
      skipped.push(candidate);
      continue;
    }
    const slot = gridSlots[toCreate.length];
    toCreate.push({
      code: candidate,
      name: candidate,
      posX: slot?.posX ?? 0,
      posY: slot?.posY ?? 0,
    });
    reservedCodes.push(candidate);
  }

  if (toCreate.length === 0) {
    return { created: [], skipped };
  }

  const created = await prisma.$transaction(
    toCreate.map((row) =>
      prisma.posTable.create({
        data: {
          organizationId,
          outletId,
          hallId,
          code: row.code,
          name: row.name,
          seats,
          zone: null,
          posX: row.posX,
          posY: row.posY,
        },
        select: { id: true, code: true, name: true },
      }),
    ),
  );

  return { created, skipped };
}

export function suggestBulkStartNumber(existingCodes: string[]): number {
  const family = inferPrimaryAutonumberFamily(existingCodes);
  return maxNumericInFamily(existingCodes, family) + 1;
}

function tableCodeFamilyFilter(code: string, family: string): boolean {
  return tableCodeFamily(code) === family;
}

export function findPosTableById(id: string) {
  return prisma.posTable.findUnique({ where: { id } });
}

export function updatePosTable(id: string, data: Prisma.PosTableUpdateInput) {
  return prisma.posTable.update({ where: { id }, data });
}

export function deletePosTable(id: string) {
  return prisma.posTable.delete({ where: { id } });
}

export function listPosHallsForOutlet(outletId: string) {
  return prisma.posHall.findMany({
    where: { outletId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { tables: true } } },
  });
}

export function listPosHallNamesForOutlet(outletId: string) {
  return prisma.posHall.findMany({
    where: { outletId },
    select: { name: true },
  });
}

export function findPosHallWithHighestSortOrder(outletId: string) {
  return prisma.posHall.findFirst({
    where: { outletId },
    orderBy: { sortOrder: "desc" },
  });
}

export function createPosHall(data: {
  organizationId: string;
  outletId: string;
  name: string;
  sortOrder: number;
}) {
  return prisma.posHall.create({
    data: {
      organizationId: data.organizationId,
      outletId: data.outletId,
      name: data.name,
      sortOrder: data.sortOrder,
    },
  });
}

export function findPosHallById(id: string) {
  return prisma.posHall.findUnique({ where: { id } });
}

export function listPosHallsOrderedForOutlet(outletId: string) {
  return prisma.posHall.findMany({
    where: { outletId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }, { id: "asc" }],
  });
}

export function applyPosHallSortOrders(updates: Array<{ id: string; sortOrder: number }>) {
  return prisma.$transaction(
    updates.map((row) =>
      prisma.posHall.update({ where: { id: row.id }, data: { sortOrder: row.sortOrder } }),
    ),
  );
}

export function listOtherPosHallNames(outletId: string, excludeHallId: string) {
  return prisma.posHall.findMany({
    where: { outletId, NOT: { id: excludeHallId } },
    select: { name: true },
  });
}

export function updatePosHall(id: string, data: Prisma.PosHallUpdateInput) {
  return prisma.posHall.update({ where: { id }, data });
}

export function findPosHallWithTableStatuses(id: string) {
  return prisma.posHall.findUnique({
    where: { id },
    include: { tables: { select: { status: true, currentTicketId: true } } },
  });
}

export function deletePosHallAndDetachTables(hallId: string) {
  return prisma.$transaction([
    prisma.posTable.updateMany({ where: { hallId }, data: { hallId: null } }),
    prisma.posHall.delete({ where: { id: hallId } }),
  ]);
}
