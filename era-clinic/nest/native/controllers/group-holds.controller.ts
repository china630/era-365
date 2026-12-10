import { Controller, Get, HttpCode, Patch, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { clinicBody, withClinicStaff } from "../../bridge";
import { handleRouteError, requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import {
  createGroupHold,
  listGroupHoldViews,
  placeGroupMembers,
  releaseGroupHold,
  reportGroupHoldConflicts,
  updateGroupHold,
} from "@/domain/planning/group-hold.service";

const windowSchema = z.object({
  startMinute: z.number().int().min(0).max(24 * 60),
  endMinute: z.number().int().min(1).max(24 * 60),
});

const writeSchema = z.object({
  name: z.string().trim().min(1).max(200),
  reason: z.string().trim().min(1).max(500),
  groupCode: z.string().trim().min(1).max(64),
  dateFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dateTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  windows: z.array(windowSchema).min(1).max(8),
  scope: z.enum(["ALL_PROCEDURES", "PROCEDURE_TYPES", "RESOURCES"]),
  procedureTypeIds: z.array(z.string().min(1)).max(40).optional(),
  resourceIds: z.array(z.string().min(1)).max(40).optional(),
  mode: z.enum(["FULL_BLOCK", "RESERVE_N"]),
  reserveCount: z.number().int().positive().max(500).nullable().optional(),
  autoReleaseHours: z.number().int().min(0).max(240).nullable().optional(),
  status: z.enum(["DRAFT", "ACTIVE"]).optional(),
});

const placeSchema = z.object({
  members: z
    .array(
      z.object({
        key: z.string().min(1).max(80),
        displayName: z.string().trim().min(1).max(200),
        globalPersonId: z.string().max(80).nullable().optional(),
        patientRefId: z.string().max(80).nullable().optional(),
        hotelReservationId: z.string().max(80).nullable().optional(),
      }),
    )
    .min(1)
    .max(200),
  slotMinutes: z.number().int().min(5).max(180).optional(),
});

function ymdQuery(req: Request, name: string): string | undefined {
  const url = new URL(req.originalUrl ?? req.url ?? "/", "http://127.0.0.1");
  const value = url.searchParams.get(name);
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

@Controller()
export class GroupHoldsController {
  @UseGuards(ClinicApiGuard)
  @Get("api/group-holds")
  @HttpCode(200)
  async list(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      try {
        const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_GROUP_HOLD_READ);
        if (denied) return clinicBody(denied);
        const holds = await listGroupHoldViews({
          fromYmd: ymdQuery(httpReq, "from"),
          toYmd: ymdQuery(httpReq, "to"),
        });
        return { holds };
      } catch (err) {
        return clinicBody(handleRouteError(err));
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/group-holds")
  @HttpCode(200)
  async create(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      try {
        const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_GROUP_HOLD_MANAGE);
        if (denied) return clinicBody(denied);
        const body = writeSchema.parse(httpReq.body);
        const hold = await createGroupHold(body, { userId: session?.sub ?? null });
        return { hold };
      } catch (err) {
        return clinicBody(handleRouteError(err));
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Patch("api/group-holds/:id")
  @HttpCode(200)
  async update(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      try {
        const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_GROUP_HOLD_MANAGE);
        if (denied) return clinicBody(denied);
        const body = writeSchema.parse(httpReq.body);
        const hold = await updateGroupHold(String(httpReq.params.id), body, {
          userId: session?.sub ?? null,
        });
        return { hold };
      } catch (err) {
        return clinicBody(handleRouteError(err));
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/group-holds/:id/release")
  @HttpCode(200)
  async release(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      try {
        const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_GROUP_HOLD_MANAGE);
        if (denied) return clinicBody(denied);
        const hold = await releaseGroupHold(String(httpReq.params.id), {
          userId: session?.sub ?? null,
        });
        return { hold };
      } catch (err) {
        return clinicBody(handleRouteError(err));
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/group-holds/:id/conflicts")
  @HttpCode(200)
  async conflicts(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      try {
        const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_GROUP_HOLD_READ);
        if (denied) return clinicBody(denied);
        const conflicts = await reportGroupHoldConflicts(String(httpReq.params.id));
        return { conflicts, moved: false };
      } catch (err) {
        return clinicBody(handleRouteError(err));
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/group-holds/:id/placements")
  @HttpCode(200)
  async place(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      try {
        const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_GROUP_HOLD_MANAGE);
        if (denied) return clinicBody(denied);
        const body = placeSchema.parse(httpReq.body);
        const result = await placeGroupMembers({
          groupHoldId: String(httpReq.params.id),
          members: body.members,
          slotMinutes: body.slotMinutes,
          actor: { userId: session?.sub ?? null },
        });
        return result;
      } catch (err) {
        return clinicBody(handleRouteError(err));
      }
    });
  }
}
