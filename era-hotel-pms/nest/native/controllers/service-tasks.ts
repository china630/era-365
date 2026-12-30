import { Controller, Delete, Get, HttpCode, HttpException, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { z } from "zod";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { assertAnyPermission } from "@/lib/auth/require";
import { serialize } from "@/lib/serialize";
import {
  addServiceTaskPhoto,
  createChecklistTemplate,
  createServiceTask,
  getChecklistTemplate,
  getServiceTask,
  listChecklistTemplates,
  listServiceTasks,
  retireChecklistTemplate,
  ServiceTaskError,
  serviceTaskMetrics,
  setChecklistItem,
  setServiceTaskStatus,
  syncLegacyServiceTasks,
  updateChecklistTemplate,
  updateServiceTask,
  type AuditCtx,
} from "@/lib/services/hotel-service-tasks.service";
import { parseChecklistItems } from "@/lib/services/hotel-service-task-rules";
import { nestHeader } from "../../bridge";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";

const taskType = z.enum(["HOUSEKEEPING", "MAINTENANCE", "GUEST_SERVICE", "INSPECTION"]);
const priority = z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]);
const status = z.enum(["OPEN", "IN_PROGRESS", "COMPLETED", "CANCELLED"]);
const checklistItem = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  label: z.string().min(1).max(200),
  required: z.boolean(),
});
const codeSchema = z.string().regex(/^[A-Z0-9_]{2,32}$/);

const templateBody = z.object({
  code: codeSchema,
  name: z.string().min(1).max(120),
  taskType,
  defaultSlaMinutes: z.number().int().positive().max(10080).nullable().optional(),
  items: z.array(checklistItem).max(40),
  isActive: z.boolean().optional(),
});

const createBody = z.object({
  type: taskType,
  title: z.string().min(1).max(200),
  description: z.string().max(2000).nullable().optional(),
  priority: priority.optional(),
  roomId: z.string().uuid().nullable().optional(),
  buildingId: z.string().uuid().nullable().optional(),
  reservationId: z.string().uuid().nullable().optional(),
  assigneeId: z.string().min(1).max(80).nullable().optional(),
  templateId: z.string().uuid().nullable().optional(),
  slaMinutes: z.number().int().positive().max(10080).nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
});

function auditFrom(session: SatelliteStaffSessionPayload, httpReq: Request): AuditCtx {
  return {
    userId: session.sub,
    request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
  };
}

function withServiceTaskTenant<T>(
  session: SatelliteStaffSessionPayload,
  write: boolean,
  fn: () => Promise<T>,
) {
  return withHotelTenant(session, async () => {
    assertAnyPermission(
      session,
      write
        ? [PERMISSIONS.SERVICE_TASKS_MANAGE, PERMISSIONS.HOUSEKEEPING_MANAGE]
        : [PERMISSIONS.SERVICE_TASKS_READ, PERMISSIONS.SERVICE_TASKS_MANAGE, PERMISSIONS.HOUSEKEEPING_MANAGE],
    );
    try {
      return serialize(await fn());
    } catch (err) {
      if (err instanceof ServiceTaskError) {
        throw new HttpException({ error: err.message, code: err.code }, err.status);
      }
      throw err;
    }
  });
}

function flag(value: string | null): boolean | undefined {
  if (value === "1" || value === "true") return true;
  if (value === "0" || value === "false") return false;
  return undefined;
}

@Controller()
@UseGuards(HotelStaffGuard)
export class ServiceTasksController {
  @Get("api/service-tasks/templates")
  @HttpCode(200)
  listTemplates(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withServiceTaskTenant(session, false, async () => {
      const url = new URL(httpReq.originalUrl ?? httpReq.url, "http://127.0.0.1");
      const taskTypeRaw = url.searchParams.get("taskType");
      const parsed = taskTypeRaw ? taskType.parse(taskTypeRaw) : undefined;
      return listChecklistTemplates({
        taskType: parsed,
        activeOnly: flag(url.searchParams.get("active")) === true,
      });
    });
  }

  @Post("api/service-tasks/templates")
  @HttpCode(201)
  createTemplate(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withServiceTaskTenant(session, true, async () => {
      const body = templateBody.parse(httpReq.body);
      const items = parseChecklistItems(body.items);
      if (items.length !== body.items.length) {
        throw new ServiceTaskError("Checklist items are invalid", 400, "CHECKLIST_ITEM");
      }
      return createChecklistTemplate(
        { ...body, organizationId: session.organizationId, items },
        auditFrom(session, httpReq),
      );
    });
  }

  @Get("api/service-tasks/templates/:id")
  @HttpCode(200)
  getTemplate(@Param("id") id: string, @Staff() session: SatelliteStaffSessionPayload) {
    return withServiceTaskTenant(session, false, () => getChecklistTemplate(id));
  }

  @Patch("api/service-tasks/templates/:id")
  @HttpCode(200)
  patchTemplate(@Param("id") id: string, @Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withServiceTaskTenant(session, true, async () => {
      const body = templateBody.partial().parse(httpReq.body);
      const items = body.items ? parseChecklistItems(body.items) : undefined;
      if (body.items && items && items.length !== body.items.length) {
        throw new ServiceTaskError("Checklist items are invalid", 400, "CHECKLIST_ITEM");
      }
      return updateChecklistTemplate(id, { ...body, items }, auditFrom(session, httpReq));
    });
  }

  @Delete("api/service-tasks/templates/:id")
  @HttpCode(200)
  deleteTemplate(@Param("id") id: string, @Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withServiceTaskTenant(session, true, () => retireChecklistTemplate(id, auditFrom(session, httpReq)));
  }

  @Get("api/service-tasks/metrics")
  @HttpCode(200)
  metrics(@Staff() session: SatelliteStaffSessionPayload) {
    return withServiceTaskTenant(session, false, () => serviceTaskMetrics());
  }

  @Post("api/service-tasks/sync")
  @HttpCode(200)
  sync(@Staff() session: SatelliteStaffSessionPayload) {
    return withServiceTaskTenant(session, true, () => syncLegacyServiceTasks());
  }

  @Get("api/service-tasks")
  @HttpCode(200)
  list(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withServiceTaskTenant(session, false, async () => {
      const url = new URL(httpReq.originalUrl ?? httpReq.url, "http://127.0.0.1");
      const typeRaw = url.searchParams.get("type");
      const statusRaw = url.searchParams.get("status");
      return listServiceTasks({
        type: typeRaw ? taskType.parse(typeRaw) : undefined,
        status: statusRaw ? status.parse(statusRaw) : undefined,
        buildingId: url.searchParams.get("buildingId") ?? undefined,
        assigneeId: url.searchParams.get("assigneeId") ?? undefined,
        slaBreached: flag(url.searchParams.get("slaBreached")),
      });
    });
  }

  @Post("api/service-tasks")
  @HttpCode(201)
  create(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withServiceTaskTenant(session, true, async () => {
      const body = createBody.parse(httpReq.body ?? {});
      const dueAt = body.dueAt == null ? null : new Date(body.dueAt);
      return createServiceTask(
        {
          organizationId: session.organizationId,
          type: body.type,
          title: body.title,
          description: body.description,
          priority: body.priority,
          roomId: body.roomId,
          buildingId: body.buildingId,
          reservationId: body.reservationId,
          assigneeId: body.assigneeId,
          templateId: body.templateId,
          slaMinutes: body.slaMinutes,
          dueAt,
        },
        auditFrom(session, httpReq),
      );
    });
  }

  @Get("api/service-tasks/:id")
  @HttpCode(200)
  getOne(@Param("id") id: string, @Staff() session: SatelliteStaffSessionPayload) {
    return withServiceTaskTenant(session, false, () => getServiceTask(id));
  }

  @Patch("api/service-tasks/:id")
  @HttpCode(200)
  patch(@Param("id") id: string, @Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withServiceTaskTenant(session, true, async () => {
      const body = createBody
        .omit({ type: true })
        .partial()
        .parse(httpReq.body ?? {});
      const { dueAt: rawDueAt, ...rest } = body;
      const dueAt = rawDueAt === undefined ? undefined : rawDueAt === null ? null : new Date(rawDueAt);
      return updateServiceTask(id, { ...rest, dueAt }, auditFrom(session, httpReq));
    });
  }

  @Post("api/service-tasks/:id/status")
  @HttpCode(200)
  setStatus(@Param("id") id: string, @Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withServiceTaskTenant(session, true, async () => {
      const body = z.object({ status }).parse(httpReq.body ?? {});
      return setServiceTaskStatus(id, body.status, auditFrom(session, httpReq));
    });
  }

  @Post("api/service-tasks/:id/checklist")
  @HttpCode(200)
  checklist(@Param("id") id: string, @Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withServiceTaskTenant(session, true, async () => {
      const body = z
        .object({ itemId: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/), done: z.boolean() })
        .parse(httpReq.body ?? {});
      return setChecklistItem(id, body.itemId, body.done, auditFrom(session, httpReq));
    });
  }

  @Post("api/service-tasks/:id/photos")
  @HttpCode(200)
  photo(@Param("id") id: string, @Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withServiceTaskTenant(session, true, async () => {
      const body = z.object({ key: z.string().min(8).max(180) }).parse(httpReq.body ?? {});
      return addServiceTaskPhoto(id, body.key, auditFrom(session, httpReq));
    });
  }
}
