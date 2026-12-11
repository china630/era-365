import { Body, Controller, Delete, Get, HttpCode, HttpException, Param, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import {
  listInstrumentAnalyteAliases,
  listTenantLisCodeMaps,
} from "@/domain/lis/lis-connector-admin.service";
import {
  applyCodeMapTemplate,
  listCodeMapTemplateSummaries,
  listOrgLisDevices,
} from "@/domain/lis/lis-code-map-template.service";
import {
  deleteLisCodeMap,
  LisConnectorServiceError,
  upsertLisCodeMap,
} from "@/domain/lis/lis-connector-register.service";

const upsertSchema = z.object({
  deviceId: z.string().min(1),
  deviceCode: z.string().min(1),
  analyteCode: z.string().min(1),
  serviceCode: z.string().nullable().optional(),
  unitFactor: z.number().nullable().optional(),
  unitOffset: z.number().nullable().optional(),
  deviceUnit: z.string().nullable().optional(),
  deviceName: z.string().nullable().optional(),
  needsReview: z.boolean().optional(),
  orderable: z.boolean().optional(),
});

const applySchema = z.object({
  deviceId: z.string().min(1),
  templateKey: z.string().min(1),
});

function serviceError(err: unknown): never {
  if (err instanceof LisConnectorServiceError) {
    throw new HttpException({ error: err.message, code: err.code }, err.status);
  }
  throw err;
}

@Controller()
export class AdminLisCodeMapController {
  @UseGuards(ClinicApiGuard)
  @Get("api/admin/lis-analyte-aliases")
  @HttpCode(200)
  async listAliases(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const q = url.searchParams.get("q") ?? undefined;
      const status = url.searchParams.get("status") ?? undefined;
      const limitRaw = Number(url.searchParams.get("limit") ?? "200");
      const aliases = await listInstrumentAnalyteAliases({
        q,
        status,
        limit: Number.isFinite(limitRaw) ? limitRaw : 200,
      });
      return { aliases };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/admin/lis-code-maps")
  @HttpCode(200)
  async listTenantMaps(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const q = url.searchParams.get("q") ?? undefined;
      const limitRaw = Number(url.searchParams.get("limit") ?? "500");
      const maps = await listTenantLisCodeMaps(session.organizationId, {
        q,
        limit: Number.isFinite(limitRaw) ? limitRaw : 500,
      });
      return { maps };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/admin/lis-code-map-templates")
  @HttpCode(200)
  async listTemplates(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      return {
        templates: listCodeMapTemplateSummaries(),
        devices: await listOrgLisDevices(session.organizationId),
      };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-code-maps")
  @HttpCode(200)
  async upsert(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const parsed = upsertSchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      try {
        const map = await upsertLisCodeMap({
          organizationId: session.organizationId,
          actorUserId: session.userId,
          ...parsed.data,
        });
        return { map };
      } catch (err) {
        serviceError(err);
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-code-maps/apply-template")
  @HttpCode(200)
  async applyTemplate(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const parsed = applySchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      try {
        return await applyCodeMapTemplate({
          organizationId: session.organizationId,
          actorUserId: session.userId,
          deviceId: parsed.data.deviceId,
          templateKey: parsed.data.templateKey,
        });
      } catch (err) {
        serviceError(err);
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Delete("api/admin/lis-code-maps/:id")
  @HttpCode(200)
  async remove(@Req() httpReq: Request, @Param("id") id: string) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      try {
        return await deleteLisCodeMap({
          organizationId: session.organizationId,
          actorUserId: session.userId,
          id,
        });
      } catch (err) {
        serviceError(err);
      }
    });
  }
}
