import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { bakuDateKey } from "@/lib/baku-day";
import {
  conflictingBookings,
  holdAppliesToSlot,
  holdDueForRelease,
  planGroupPlacements,
  type GroupHoldMember,
  type GroupHoldMode,
  type GroupHoldScope,
  type GroupHoldView,
  type GroupHoldWindow,
  type HoldBooking,
} from "@/domain/planning/group-hold";

export type GroupHoldWrite = {
  name: string;
  reason: string;
  groupCode: string;
  dateFrom: string;
  dateTo: string;
  windows: GroupHoldWindow[];
  scope: GroupHoldScope;
  procedureTypeIds?: string[];
  resourceIds?: string[];
  mode: GroupHoldMode;
  reserveCount?: number | null;
  autoReleaseHours?: number | null;
  status?: "DRAFT" | "ACTIVE";
};

function asWindows(value: unknown): GroupHoldWindow[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((row) => {
      if (!row || typeof row !== "object") return null;
      const startMinute = Number((row as { startMinute?: unknown }).startMinute);
      const endMinute = Number((row as { endMinute?: unknown }).endMinute);
      if (!Number.isFinite(startMinute) || !Number.isFinite(endMinute)) return null;
      return { startMinute, endMinute };
    })
    .filter((row): row is GroupHoldWindow => row != null);
}

function asIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((row) => String(row)).filter(Boolean);
}

function ymdDate(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

type HoldRow = {
  id: string;
  groupCode: string;
  dateFrom: Date;
  dateTo: Date;
  windowsJson: Prisma.JsonValue;
  scope: GroupHoldScope;
  procedureTypeIds: Prisma.JsonValue;
  resourceIds: Prisma.JsonValue;
  mode: GroupHoldMode;
  reserveCount: number | null;
  autoReleaseHours: number | null;
  status: GroupHoldView["status"];
};

export function toGroupHoldView(row: HoldRow): GroupHoldView {
  return {
    id: row.id,
    groupCode: row.groupCode,
    dateFrom: row.dateFrom.toISOString().slice(0, 10),
    dateTo: row.dateTo.toISOString().slice(0, 10),
    windows: asWindows(row.windowsJson),
    scope: row.scope,
    procedureTypeIds: asIds(row.procedureTypeIds),
    resourceIds: asIds(row.resourceIds),
    mode: row.mode,
    reserveCount: row.reserveCount ?? 0,
    autoReleaseHours: row.autoReleaseHours,
    status: row.status,
  };
}

function holdDelegate() {
  const db = prisma as unknown as {
    groupHold?: {
      findMany: (args: unknown) => Promise<HoldRow[]>;
      findFirst: (args: unknown) => Promise<HoldRow | null>;
      create: (args: unknown) => Promise<HoldRow>;
      update: (args: unknown) => Promise<HoldRow>;
    };
    groupHoldPlacement?: {
      createMany: (args: unknown) => Promise<unknown>;
      findMany: (args: unknown) => Promise<
        Array<{
          id: string;
          resourceId: string | null;
          startsAt: Date;
          endsAt: Date;
        }>
      >;
    };
  };
  return db;
}

export function validateGroupHoldWrite(input: GroupHoldWrite): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(input.dateTo)) {
    throw new Error("GROUP_HOLD_DATE");
  }
  if (input.dateTo < input.dateFrom) throw new Error("GROUP_HOLD_RANGE");
  if (!input.name.trim() || !input.reason.trim() || !input.groupCode.trim()) {
    throw new Error("GROUP_HOLD_REQUIRED");
  }
  if (input.windows.length === 0) throw new Error("GROUP_HOLD_WINDOWS");
  for (const w of input.windows) {
    if (w.startMinute < 0 || w.endMinute > 24 * 60 || w.endMinute <= w.startMinute) {
      throw new Error("GROUP_HOLD_WINDOWS");
    }
  }
  if (input.mode === "RESERVE_N" && !(Number(input.reserveCount) > 0)) {
    throw new Error("GROUP_HOLD_RESERVE");
  }
  if (input.scope === "PROCEDURE_TYPES" && !(input.procedureTypeIds && input.procedureTypeIds.length > 0)) {
    throw new Error("GROUP_HOLD_SCOPE");
  }
  if (input.scope === "RESOURCES" && !(input.resourceIds && input.resourceIds.length > 0)) {
    throw new Error("GROUP_HOLD_SCOPE");
  }
}

export async function listGroupHoldViews(range?: {
  fromYmd?: string;
  toYmd?: string;
}): Promise<GroupHoldView[]> {
  const db = holdDelegate().groupHold;
  if (!db) return [];
  const org = requestOrganizationId();
  const rows = await db.findMany({
    where: {
      organizationId: org,
      status: "ACTIVE",
      ...(range?.fromYmd ? { dateTo: { gte: ymdDate(range.fromYmd) } } : {}),
      ...(range?.toYmd ? { dateFrom: { lte: ymdDate(range.toYmd) } } : {}),
    },
    orderBy: { dateFrom: "asc" },
  });
  return rows.map(toGroupHoldView);
}

export async function createGroupHold(
  input: GroupHoldWrite,
  actor: { userId?: string | null },
): Promise<GroupHoldView> {
  validateGroupHoldWrite(input);
  const db = holdDelegate().groupHold;
  if (!db) throw new Error("GROUP_HOLD_UNAVAILABLE");
  const org = requestOrganizationId();
  const row = await db.create({
    data: {
      organizationId: org,
      name: input.name.trim(),
      reason: input.reason.trim(),
      groupCode: input.groupCode.trim(),
      dateFrom: ymdDate(input.dateFrom),
      dateTo: ymdDate(input.dateTo),
      windowsJson: input.windows,
      scope: input.scope,
      procedureTypeIds: input.procedureTypeIds ?? [],
      resourceIds: input.resourceIds ?? [],
      mode: input.mode,
      reserveCount: input.mode === "RESERVE_N" ? input.reserveCount ?? null : null,
      autoReleaseHours: input.autoReleaseHours ?? null,
      status: input.status ?? "ACTIVE",
      createdByUserId: actor.userId ?? null,
    },
  });
  await recordClinicAudit(actor, "GroupHold", row.id, "CREATE", {
    groupCode: input.groupCode,
    mode: input.mode,
    dateFrom: input.dateFrom,
    dateTo: input.dateTo,
  });
  return toGroupHoldView(row);
}

export async function updateGroupHold(
  id: string,
  input: GroupHoldWrite,
  actor: { userId?: string | null },
): Promise<GroupHoldView> {
  validateGroupHoldWrite(input);
  const db = holdDelegate().groupHold;
  if (!db) throw new Error("GROUP_HOLD_UNAVAILABLE");
  const org = requestOrganizationId();
  const existing = await db.findFirst({ where: { id, organizationId: org } });
  if (!existing) throw new Error("GROUP_HOLD_NOT_FOUND");
  const row = await db.update({
    where: { id },
    data: {
      name: input.name.trim(),
      reason: input.reason.trim(),
      groupCode: input.groupCode.trim(),
      dateFrom: ymdDate(input.dateFrom),
      dateTo: ymdDate(input.dateTo),
      windowsJson: input.windows,
      scope: input.scope,
      procedureTypeIds: input.procedureTypeIds ?? [],
      resourceIds: input.resourceIds ?? [],
      mode: input.mode,
      reserveCount: input.mode === "RESERVE_N" ? input.reserveCount ?? null : null,
      autoReleaseHours: input.autoReleaseHours ?? null,
      updatedByUserId: actor.userId ?? null,
    },
  });
  await recordClinicAudit(actor, "GroupHold", id, "UPDATE", {
    groupCode: input.groupCode,
    mode: input.mode,
  });
  return toGroupHoldView(row);
}

export async function releaseGroupHold(
  id: string,
  actor: { userId?: string | null },
  changes?: Record<string, unknown>,
): Promise<GroupHoldView> {
  const db = holdDelegate().groupHold;
  if (!db) throw new Error("GROUP_HOLD_UNAVAILABLE");
  const org = requestOrganizationId();
  const existing = await db.findFirst({ where: { id, organizationId: org } });
  if (!existing) throw new Error("GROUP_HOLD_NOT_FOUND");
  if (existing.status === "RELEASED") return toGroupHoldView(existing);
  const row = await db.update({
    where: { id },
    data: { status: "RELEASED", releasedAt: new Date(), updatedByUserId: actor.userId ?? null },
  });
  await recordClinicAudit(actor, "GroupHold", id, "RELEASE", {
    groupCode: existing.groupCode,
    ...changes,
  });
  return toGroupHoldView(row);
}

export async function releaseDueGroupHolds(now = new Date()): Promise<number> {
  const holds = await listGroupHoldViews();
  let n = 0;
  for (const hold of holds) {
    if (!holdDueForRelease(hold, now)) continue;
    await releaseGroupHold(hold.id, { userId: null }, { auto: true });
    n += 1;
  }
  return n;
}

export async function reportGroupHoldConflicts(
  id: string,
  now = new Date(),
): Promise<Array<HoldBooking & { holdId: string; groupCode: string }>> {
  const db = holdDelegate().groupHold;
  if (!db) return [];
  const org = requestOrganizationId();
  const row = await db.findFirst({ where: { id, organizationId: org } });
  if (!row) throw new Error("GROUP_HOLD_NOT_FOUND");
  const hold = toGroupHoldView(row);
  const from = new Date(`${hold.dateFrom}T00:00:00+04:00`);
  const to = new Date(`${hold.dateTo}T23:59:59+04:00`);
  const [appointments, allocations] = await Promise.all([
    prisma.appointment.findMany({
      where: {
        organizationId: org,
        status: { notIn: ["CANCELLED", "NO_SHOW"] },
        scheduledAt: { lt: to, gte: from },
      },
      select: {
        id: true,
        scheduledAt: true,
        durationMinutes: true,
        resourceId: true,
        patientRef: { select: { fullName: true } },
      },
    }),
    prisma.procedureAllocation.findMany({
      where: {
        organizationId: org,
        startsAt: { lt: to },
        endsAt: { gt: from },
        procedureOrder: { status: { notIn: ["CANCELLED", "NO_SHOW"] } },
      },
      select: {
        id: true,
        resourceId: true,
        startsAt: true,
        endsAt: true,
        procedureOrder: {
          select: { procedureTypeId: true, patientRef: { select: { fullName: true } } },
        },
      },
    }),
  ]);
  const bookings: HoldBooking[] = [
    ...appointments.map((row) => ({
      id: row.id,
      startsAt: row.scheduledAt,
      endsAt: new Date(row.scheduledAt.getTime() + row.durationMinutes * 60_000),
      procedureTypeId: null,
      resourceId: row.resourceId,
      label: row.patientRef.fullName,
    })),
    ...allocations.map((row) => ({
      id: row.id,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      procedureTypeId: row.procedureOrder.procedureTypeId,
      resourceId: row.resourceId,
      label: row.procedureOrder.patientRef.fullName,
    })),
  ];
  return conflictingBookings([hold], bookings, now);
}

export async function placeGroupMembers(input: {
  groupHoldId?: string;
  groupCode?: string;
  members: GroupHoldMember[];
  slotMinutes?: number;
  now?: Date;
  actor?: { userId?: string | null };
}): Promise<{ placed: number; skipped: Array<{ key: string; reason: string }> }> {
  const db = holdDelegate();
  if (!db.groupHold || !db.groupHoldPlacement) throw new Error("GROUP_HOLD_UNAVAILABLE");
  const org = requestOrganizationId();
  const row = input.groupHoldId
    ? await db.groupHold.findFirst({ where: { id: input.groupHoldId, organizationId: org } })
    : await db.groupHold.findFirst({
        where: { organizationId: org, groupCode: input.groupCode ?? "", status: "ACTIVE" },
        orderBy: { dateFrom: "asc" },
      });
  if (!row) throw new Error("GROUP_HOLD_NOT_FOUND");
  const hold = toGroupHoldView(row);
  const resources = hold.resourceIds.length
    ? await prisma.resource.findMany({
        where: { organizationId: org, id: { in: hold.resourceIds } },
        select: { id: true, capacity: true },
      })
    : [];
  const existing = await db.groupHoldPlacement.findMany({
    where: { organizationId: org, groupHoldId: hold.id },
    select: { id: true, resourceId: true, startsAt: true, endsAt: true },
  });
  const plan = planGroupPlacements({
    hold,
    members: input.members,
    resources: resources.map((r) => ({ id: r.id, capacity: r.capacity })),
    existing,
    slotMinutes: input.slotMinutes ?? 30,
    now: input.now ?? new Date(),
  });
  if (plan.placed.length > 0) {
    await db.groupHoldPlacement.createMany({
      data: plan.placed.map((seat) => ({
        organizationId: org,
        groupHoldId: hold.id,
        globalPersonId: seat.globalPersonId,
        patientRefId: seat.patientRefId,
        displayName: seat.displayName,
        hotelReservationId: seat.hotelReservationId,
        resourceId: seat.resourceId,
        procedureTypeId: seat.procedureTypeId,
        startsAt: seat.startsAt,
        endsAt: seat.endsAt,
      })),
    });
  }
  await recordClinicAudit(input.actor ?? {}, "GroupHold", hold.id, "PLACE", {
    placed: plan.placed.length,
    skipped: plan.skipped.length,
    groupCode: hold.groupCode,
  });
  return { placed: plan.placed.length, skipped: plan.skipped };
}

export async function loadPlacementAllocations(fromYmd: string, toYmd: string) {
  const db = holdDelegate().groupHoldPlacement;
  if (!db) return [];
  const org = requestOrganizationId();
  const from = new Date(`${fromYmd}T00:00:00+04:00`);
  const to = new Date(`${toYmd}T23:59:59+04:00`);
  const rows = await db.findMany({
    where: { organizationId: org, startsAt: { lt: to }, endsAt: { gt: from } },
  });
  return rows
    .filter((row) => row.resourceId)
    .map((row) => ({
      role: "LOCATION" as const,
      resourceId: row.resourceId,
      practitionerId: null,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      procedureOrderId: row.id,
      resourceGapMinutes: 0,
    }));
}

export function slotHeldForOverlay(
  holds: GroupHoldView[],
  slotStart: Date,
  slotEnd: Date,
  procedureTypeId: string | null,
  resourceId: string | null,
  now: Date,
): boolean {
  return holds.some((hold) =>
    holdAppliesToSlot(hold, slotStart, slotEnd, procedureTypeId, resourceId, now),
  );
}

export function todayStamp(now = new Date()): string {
  return bakuDateKey(now);
}
