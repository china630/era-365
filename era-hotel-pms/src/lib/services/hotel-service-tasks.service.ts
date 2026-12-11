import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordHotelAudit } from "@/lib/satellite-audit";
import {
  checklistProgress,
  computeSlaBreached,
  dueAtFromSla,
  isStoragePhotoKey,
  mapHkStatusToUnified,
  mapUnifiedToHk,
  mapUnifiedToWo,
  mapWoStatusToUnified,
  missingRequiredItems,
  parseChecklistItems,
  parseChecklistState,
  parsePhotoKeys,
  type ChecklistItem,
  type ServiceTaskPriority,
  type ServiceTaskStatus,
  type ServiceTaskType,
} from "@/lib/services/hotel-service-task-rules";

export class ServiceTaskError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
  }
}

export type AuditCtx = {
  userId?: string | null;
  request?: { headers: { get(name: string): string | null } };
};

type TaskRow = {
  id: string;
  organizationId: string;
  type: ServiceTaskType;
  title: string;
  description: string | null;
  priority: ServiceTaskPriority;
  status: ServiceTaskStatus;
  roomId: string | null;
  buildingId: string | null;
  reservationId: string | null;
  assigneeId: string | null;
  templateId: string | null;
  checklistState: unknown;
  photoKeys: unknown;
  slaMinutes: number | null;
  dueAt: Date | null;
  startedAt: Date | null;
  completedAt: Date | null;
  slaBreached: boolean;
  legacyHousekeepingTaskId: string | null;
  legacyWorkOrderId: string | null;
  createdBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  template?: { items: unknown } | null;
};

const taskInclude = { template: { select: { items: true } } } as const;

function present(row: TaskRow, now = new Date()) {
  const items = parseChecklistItems(row.template?.items);
  const state = parseChecklistState(row.checklistState);
  const breached = computeSlaBreached({
    status: row.status,
    dueAt: row.dueAt,
    completedAt: row.completedAt,
    now,
  });
  return {
    ...row,
    checklistItems: items,
    checklistState: state,
    photoKeys: parsePhotoKeys(row.photoKeys),
    progress: checklistProgress(items, state),
    slaBreached: breached,
  };
}

async function audit(ctx: AuditCtx, id: string, action: string, changes: Record<string, unknown>) {
  await recordHotelAudit(ctx, "HotelServiceTask", id, action, changes);
}

async function loadTask(id: string): Promise<TaskRow> {
  const row = await prisma.hotelServiceTask.findFirst({ where: { id }, include: taskInclude });
  if (!row) throw new ServiceTaskError("Task not found", 404, "NOT_FOUND");
  return row as TaskRow;
}

function isUniqueConflict(err: unknown): boolean {
  return Boolean(err && typeof err === "object" && (err as { code?: string }).code === "P2002");
}

/** Idempotent pull of active housekeeping tasks and work orders into the unified registry. */
export async function syncLegacyServiceTasks(): Promise<{ housekeepingCreated: number; maintenanceCreated: number }> {
  const activeHk = await prisma.housekeepingTask.findMany({
    where: { status: { in: ["PENDING", "IN_PROGRESS"] } },
  });
  const hkIds = activeHk.map((row) => row.id);
  const linkedHk = hkIds.length
    ? await prisma.hotelServiceTask.findMany({
        where: { legacyHousekeepingTaskId: { in: hkIds } },
      })
    : [];
  const hkByLegacy = new Map(linkedHk.map((row) => [row.legacyHousekeepingTaskId, row]));
  let housekeepingCreated = 0;
  for (const hk of activeHk) {
    const mapped = mapHkStatusToUnified(hk.status);
    const existing = hkByLegacy.get(hk.id);
    if (!existing) {
      try {
        await prisma.hotelServiceTask.create({
          data: {
            organizationId: hk.organizationId,
            type: "HOUSEKEEPING",
            title: hk.notes?.trim() || "Housekeeping",
            status: mapped,
            roomId: hk.roomId,
            assigneeId: hk.housekeeperId,
            legacyHousekeepingTaskId: hk.id,
            startedAt: mapped === "IN_PROGRESS" ? new Date() : null,
          },
        });
        housekeepingCreated += 1;
      } catch (err) {
        if (!isUniqueConflict(err)) throw err;
      }
      continue;
    }
    if (existing.status === "OPEN" || existing.status === "IN_PROGRESS") {
      if (existing.status !== mapped) {
        await prisma.hotelServiceTask.update({
          where: { id: existing.id },
          data: {
            status: mapped,
            startedAt: mapped === "IN_PROGRESS" ? existing.startedAt ?? new Date() : existing.startedAt,
            completedAt: mapped === "COMPLETED" ? new Date() : null,
          },
        });
      }
    }
  }

  const activeWo = await prisma.maintenanceWorkOrder.findMany({
    where: { status: { in: ["OPEN", "IN_PROGRESS"] } },
  });
  const woIds = activeWo.map((row) => row.id);
  const linkedWo = woIds.length
    ? await prisma.hotelServiceTask.findMany({ where: { legacyWorkOrderId: { in: woIds } } })
    : [];
  const woByLegacy = new Map(linkedWo.map((row) => [row.legacyWorkOrderId, row]));
  let maintenanceCreated = 0;
  for (const wo of activeWo) {
    const mapped = mapWoStatusToUnified(wo.status);
    const existing = woByLegacy.get(wo.id);
    if (!existing) {
      try {
        await prisma.hotelServiceTask.create({
          data: {
            organizationId: wo.organizationId,
            type: "MAINTENANCE",
            title: wo.title,
            description: wo.description,
            priority: wo.priority === "HIGH" ? "HIGH" : wo.priority === "LOW" ? "LOW" : "NORMAL",
            status: mapped,
            roomId: wo.roomId,
            assigneeId: wo.assigneeId,
            legacyWorkOrderId: wo.id,
            startedAt: mapped === "IN_PROGRESS" ? new Date() : null,
          },
        });
        maintenanceCreated += 1;
      } catch (err) {
        if (!isUniqueConflict(err)) throw err;
      }
      continue;
    }
    if ((existing.status === "OPEN" || existing.status === "IN_PROGRESS") && existing.status !== mapped) {
      await prisma.hotelServiceTask.update({
        where: { id: existing.id },
        data: { status: mapped, assigneeId: wo.assigneeId ?? existing.assigneeId },
      });
    }
  }

  const openLinked = await prisma.hotelServiceTask.findMany({
    where: {
      status: { in: ["OPEN", "IN_PROGRESS"] },
      OR: [{ legacyHousekeepingTaskId: { not: null } }, { legacyWorkOrderId: { not: null } }],
    },
  });
  const pendingHkIds = openLinked.map((row) => row.legacyHousekeepingTaskId).filter((id): id is string => Boolean(id));
  const pendingWoIds = openLinked.map((row) => row.legacyWorkOrderId).filter((id): id is string => Boolean(id));
  const hkRows = pendingHkIds.length
    ? await prisma.housekeepingTask.findMany({ where: { id: { in: pendingHkIds } } })
    : [];
  const woRows = pendingWoIds.length
    ? await prisma.maintenanceWorkOrder.findMany({ where: { id: { in: pendingWoIds } } })
    : [];
  const hkStatus = new Map(hkRows.map((row) => [row.id, row.status]));
  const woStatus = new Map(woRows.map((row) => [row.id, row.status]));
  for (const task of openLinked) {
    const next = task.legacyHousekeepingTaskId
      ? hkStatus.has(task.legacyHousekeepingTaskId)
        ? mapHkStatusToUnified(hkStatus.get(task.legacyHousekeepingTaskId)!)
        : null
      : task.legacyWorkOrderId && woStatus.has(task.legacyWorkOrderId)
        ? mapWoStatusToUnified(woStatus.get(task.legacyWorkOrderId)!)
        : null;
    if (!next || next === task.status) continue;
    if (next === "OPEN" || next === "IN_PROGRESS") continue;
    await prisma.hotelServiceTask.update({
      where: { id: task.id },
      data: {
        status: next,
        completedAt: next === "COMPLETED" ? new Date() : task.completedAt,
      },
    });
  }

  return { housekeepingCreated, maintenanceCreated };
}

async function refreshOpenBreaches(now: Date) {
  await prisma.hotelServiceTask.updateMany({
    where: {
      status: { in: ["OPEN", "IN_PROGRESS"] },
      slaBreached: false,
      dueAt: { lt: now },
    },
    data: { slaBreached: true },
  });
}

export async function listServiceTasks(filters: {
  type?: ServiceTaskType;
  status?: ServiceTaskStatus;
  buildingId?: string;
  assigneeId?: string;
  slaBreached?: boolean;
}) {
  await syncLegacyServiceTasks();
  const now = new Date();
  await refreshOpenBreaches(now);
  const where: Prisma.HotelServiceTaskWhereInput = {};
  if (filters.type) where.type = filters.type;
  if (filters.status) where.status = filters.status;
  if (filters.buildingId) where.buildingId = filters.buildingId;
  if (filters.assigneeId) where.assigneeId = filters.assigneeId;
  if (filters.slaBreached === true) {
    where.OR = [
      { slaBreached: true },
      { dueAt: { lt: now }, status: { in: ["OPEN", "IN_PROGRESS"] } },
    ];
  } else if (filters.slaBreached === false) {
    where.slaBreached = false;
    where.OR = [{ dueAt: null }, { dueAt: { gte: now } }, { status: { in: ["COMPLETED", "CANCELLED"] } }];
  }
  const rows = await prisma.hotelServiceTask.findMany({
    where,
    include: taskInclude,
    orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }],
    take: 200,
  });
  return rows.map((row) => present(row as TaskRow, now));
}

export async function getServiceTask(id: string) {
  return present(await loadTask(id));
}

async function writeLegacy(task: TaskRow, status: ServiceTaskStatus, assigneeId: string | null) {
  if (task.legacyHousekeepingTaskId) {
    const data: { status: "PENDING" | "IN_PROGRESS" | "DONE"; housekeeperId?: string | null } = {
      status: mapUnifiedToHk(status),
    };
    if (assigneeId) {
      const maid = await prisma.housekeeper.findUnique({ where: { id: assigneeId } });
      if (maid) data.housekeeperId = assigneeId;
    } else if (assigneeId === null) {
      data.housekeeperId = null;
    }
    await prisma.housekeepingTask.update({
      where: { id: task.legacyHousekeepingTaskId },
      data,
    });
  }
  if (task.legacyWorkOrderId) {
    await prisma.maintenanceWorkOrder.update({
      where: { id: task.legacyWorkOrderId },
      data: {
        status: mapUnifiedToWo(status),
        assigneeId,
        completedAt: status === "COMPLETED" ? new Date() : null,
      },
    });
  }
}

async function ensureLegacy(input: {
  organizationId: string;
  type: ServiceTaskType;
  title: string;
  description?: string | null;
  roomId?: string | null;
  priority: ServiceTaskPriority;
}): Promise<{ legacyHousekeepingTaskId?: string; legacyWorkOrderId?: string }> {
  if (input.type === "HOUSEKEEPING" && input.roomId) {
    const hk = await prisma.housekeepingTask.create({
      data: {
        organizationId: input.organizationId,
        roomId: input.roomId,
        status: "PENDING",
        notes: input.title,
        jobType: "OTHER",
      },
    });
    return { legacyHousekeepingTaskId: hk.id };
  }
  if (input.type === "MAINTENANCE") {
    const wo = await prisma.maintenanceWorkOrder.create({
      data: {
        organizationId: input.organizationId,
        roomId: input.roomId ?? null,
        title: input.title,
        description: input.description ?? null,
        priority: input.priority === "URGENT" || input.priority === "HIGH" ? "HIGH" : input.priority === "LOW" ? "LOW" : "NORMAL",
        status: "OPEN",
      },
    });
    return { legacyWorkOrderId: wo.id };
  }
  return {};
}

export async function createServiceTask(
  input: {
    organizationId: string;
    type: ServiceTaskType;
    title: string;
    description?: string | null;
    priority?: ServiceTaskPriority;
    roomId?: string | null;
    buildingId?: string | null;
    reservationId?: string | null;
    assigneeId?: string | null;
    templateId?: string | null;
    slaMinutes?: number | null;
    dueAt?: Date | null;
  },
  ctx: AuditCtx,
) {
  const now = new Date();
  let slaMinutes = input.slaMinutes ?? null;
  let items: ChecklistItem[] = [];
  if (input.templateId) {
    const template = await prisma.hotelTaskChecklistTemplate.findFirst({
      where: { id: input.templateId, isActive: true },
    });
    if (!template) throw new ServiceTaskError("Checklist template not found", 404, "TEMPLATE_NOT_FOUND");
    if (template.taskType !== input.type) {
      throw new ServiceTaskError("Template type does not match the task", 400, "TEMPLATE_TYPE");
    }
    items = parseChecklistItems(template.items);
    if (slaMinutes == null) slaMinutes = template.defaultSlaMinutes;
  }
  const dueAt = input.dueAt ?? dueAtFromSla(slaMinutes, now);
  const legacy = await ensureLegacy({
    organizationId: input.organizationId,
    type: input.type,
    title: input.title,
    description: input.description,
    roomId: input.roomId,
    priority: input.priority ?? "NORMAL",
  });
  const created = await prisma.hotelServiceTask.create({
    data: {
      organizationId: input.organizationId,
      type: input.type,
      title: input.title,
      description: input.description ?? null,
      priority: input.priority ?? "NORMAL",
      status: "OPEN",
      roomId: input.roomId ?? null,
      buildingId: input.buildingId ?? null,
      reservationId: input.reservationId ?? null,
      assigneeId: input.assigneeId ?? null,
      templateId: input.templateId ?? null,
      checklistState: {},
      photoKeys: [],
      slaMinutes,
      dueAt,
      slaBreached: computeSlaBreached({ status: "OPEN", dueAt, completedAt: null, now }),
      createdBy: ctx.userId ?? null,
      ...legacy,
    },
    include: taskInclude,
  });
  await audit(ctx, created.id, "CREATE", {
    type: created.type,
    title: created.title,
    templateId: created.templateId,
    legacyHousekeepingTaskId: created.legacyHousekeepingTaskId,
    legacyWorkOrderId: created.legacyWorkOrderId,
    checklistItems: items.length,
  });
  if (created.assigneeId) {
    await audit(ctx, created.id, "ASSIGN", { assigneeId: created.assigneeId });
  }
  return present(created as TaskRow, now);
}

export async function updateServiceTask(
  id: string,
  patch: {
    title?: string;
    description?: string | null;
    priority?: ServiceTaskPriority;
    roomId?: string | null;
    buildingId?: string | null;
    reservationId?: string | null;
    assigneeId?: string | null;
    slaMinutes?: number | null;
    dueAt?: Date | null;
  },
  ctx: AuditCtx,
) {
  const current = await loadTask(id);
  const nextAssignee = patch.assigneeId === undefined ? current.assigneeId : patch.assigneeId;
  const dueAt = patch.dueAt === undefined ? current.dueAt : patch.dueAt;
  const updated = await prisma.hotelServiceTask.update({
    where: { id },
    data: {
      title: patch.title,
      description: patch.description,
      priority: patch.priority,
      roomId: patch.roomId,
      buildingId: patch.buildingId,
      reservationId: patch.reservationId,
      assigneeId: patch.assigneeId,
      slaMinutes: patch.slaMinutes,
      dueAt,
      slaBreached: computeSlaBreached({
        status: current.status,
        dueAt,
        completedAt: current.completedAt,
      }),
    },
    include: taskInclude,
  });
  if (patch.assigneeId !== undefined && patch.assigneeId !== current.assigneeId) {
    await writeLegacy(current, current.status, nextAssignee);
    await audit(ctx, id, "ASSIGN", { from: current.assigneeId, to: nextAssignee });
  }
  return present(updated as TaskRow);
}

export async function setServiceTaskStatus(id: string, status: ServiceTaskStatus, ctx: AuditCtx) {
  const current = await loadTask(id);
  if (status === "COMPLETED") {
    const items = parseChecklistItems(current.template?.items);
    const missing = missingRequiredItems(items, parseChecklistState(current.checklistState));
    if (missing.length > 0) {
      throw new ServiceTaskError("Required checklist items are open", 409, "CHECKLIST_REQUIRED");
    }
  }
  const now = new Date();
  const startedAt =
    status === "IN_PROGRESS" ? current.startedAt ?? now : status === "OPEN" ? null : current.startedAt;
  const completedAt = status === "COMPLETED" ? now : null;
  const updated = await prisma.hotelServiceTask.update({
    where: { id },
    data: {
      status,
      startedAt,
      completedAt,
      slaBreached: computeSlaBreached({ status, dueAt: current.dueAt, completedAt, now }),
    },
    include: taskInclude,
  });
  await writeLegacy({ ...current, status }, status, current.assigneeId);
  await audit(ctx, id, "STATUS", { from: current.status, to: status });
  return present(updated as TaskRow, now);
}

export async function setChecklistItem(id: string, itemId: string, done: boolean, ctx: AuditCtx) {
  const current = await loadTask(id);
  const items = parseChecklistItems(current.template?.items);
  if (!items.some((item) => item.id === itemId)) {
    throw new ServiceTaskError("Checklist item is not on this task", 400, "CHECKLIST_ITEM");
  }
  const state = parseChecklistState(current.checklistState);
  state[itemId] = done;
  const updated = await prisma.hotelServiceTask.update({
    where: { id },
    data: { checklistState: state },
    include: taskInclude,
  });
  await audit(ctx, id, "CHECKLIST", { itemId, done });
  return present(updated as TaskRow);
}

export async function addServiceTaskPhoto(id: string, key: string, ctx: AuditCtx) {
  const current = await loadTask(id);
  if (!isStoragePhotoKey(key, current.organizationId)) {
    throw new ServiceTaskError("Photo key is not an @era/storage object key", 400, "BAD_PHOTO_KEY");
  }
  const keys = parsePhotoKeys(current.photoKeys);
  if (!keys.includes(key)) keys.push(key);
  if (keys.length > 12) throw new ServiceTaskError("Too many photos", 400, "PHOTO_LIMIT");
  const updated = await prisma.hotelServiceTask.update({
    where: { id },
    data: { photoKeys: keys },
    include: taskInclude,
  });
  await audit(ctx, id, "PHOTO", { key });
  return present(updated as TaskRow);
}

export async function serviceTaskMetrics() {
  await syncLegacyServiceTasks();
  const now = new Date();
  await refreshOpenBreaches(now);
  const rows = await prisma.hotelServiceTask.findMany({
    select: { type: true, status: true, dueAt: true, completedAt: true, slaBreached: true },
  });
  const byType: Record<string, { open: number; breached: number; completed: number }> = {};
  let open = 0;
  let inProgress = 0;
  let breached = 0;
  let completedOnTime = 0;
  let completedLate = 0;
  for (const row of rows) {
    const status = row.status as ServiceTaskStatus;
    const late = computeSlaBreached({
      status,
      dueAt: row.dueAt,
      completedAt: row.completedAt,
      now,
    });
    const bucket = (byType[row.type] ??= { open: 0, breached: 0, completed: 0 });
    if (status === "OPEN" || status === "IN_PROGRESS") {
      bucket.open += 1;
      if (status === "OPEN") open += 1;
      else inProgress += 1;
      if (late) {
        bucket.breached += 1;
        breached += 1;
      }
    } else if (status === "COMPLETED") {
      bucket.completed += 1;
      if (late) completedLate += 1;
      else completedOnTime += 1;
    }
  }
  return { open, inProgress, breached, completedOnTime, completedLate, byType };
}

export type TemplateInput = {
  organizationId: string;
  code: string;
  name: string;
  taskType: ServiceTaskType;
  defaultSlaMinutes?: number | null;
  items: ChecklistItem[];
  isActive?: boolean;
};

function presentTemplate(row: {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  taskType: ServiceTaskType;
  defaultSlaMinutes: number | null;
  items: unknown;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}) {
  return { ...row, items: parseChecklistItems(row.items) };
}

export async function listChecklistTemplates(filters: { taskType?: ServiceTaskType; activeOnly?: boolean }) {
  const rows = await prisma.hotelTaskChecklistTemplate.findMany({
    where: {
      taskType: filters.taskType,
      isActive: filters.activeOnly ? true : undefined,
    },
    orderBy: { code: "asc" },
  });
  return rows.map((row) => presentTemplate(row as Parameters<typeof presentTemplate>[0]));
}

export async function getChecklistTemplate(id: string) {
  const row = await prisma.hotelTaskChecklistTemplate.findFirst({ where: { id } });
  if (!row) throw new ServiceTaskError("Template not found", 404, "NOT_FOUND");
  return presentTemplate(row as Parameters<typeof presentTemplate>[0]);
}

export async function createChecklistTemplate(input: TemplateInput, ctx: AuditCtx) {
  const created = await prisma.hotelTaskChecklistTemplate.create({
    data: {
      organizationId: input.organizationId,
      code: input.code,
      name: input.name,
      taskType: input.taskType,
      defaultSlaMinutes: input.defaultSlaMinutes ?? null,
      items: input.items,
      isActive: input.isActive ?? true,
    },
  });
  await recordHotelAudit(ctx, "HotelTaskChecklistTemplate", created.id, "CREATE", {
    code: created.code,
    taskType: created.taskType,
  });
  return presentTemplate(created as Parameters<typeof presentTemplate>[0]);
}

export async function updateChecklistTemplate(
  id: string,
  patch: Partial<Omit<TemplateInput, "organizationId">>,
  ctx: AuditCtx,
) {
  const existing = await prisma.hotelTaskChecklistTemplate.findFirst({ where: { id } });
  if (!existing) throw new ServiceTaskError("Template not found", 404, "NOT_FOUND");
  const updated = await prisma.hotelTaskChecklistTemplate.update({
    where: { id },
    data: {
      code: patch.code,
      name: patch.name,
      taskType: patch.taskType,
      defaultSlaMinutes: patch.defaultSlaMinutes,
      items: patch.items,
      isActive: patch.isActive,
    },
  });
  await recordHotelAudit(ctx, "HotelTaskChecklistTemplate", id, "UPDATE", {
    code: patch.code,
    isActive: patch.isActive,
  });
  return presentTemplate(updated as Parameters<typeof presentTemplate>[0]);
}

export async function retireChecklistTemplate(id: string, ctx: AuditCtx) {
  const existing = await prisma.hotelTaskChecklistTemplate.findFirst({ where: { id } });
  if (!existing) throw new ServiceTaskError("Template not found", 404, "NOT_FOUND");
  const updated = await prisma.hotelTaskChecklistTemplate.update({
    where: { id },
    data: { isActive: false },
  });
  await recordHotelAudit(ctx, "HotelTaskChecklistTemplate", id, "RETIRE", { code: existing.code });
  return presentTemplate(updated as Parameters<typeof presentTemplate>[0]);
}
