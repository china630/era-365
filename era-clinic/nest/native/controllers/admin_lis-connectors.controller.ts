import { Body, Controller, Get, HttpCode, HttpException, Param, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import {
  createLisConnectorPending,
  listInboundHeld,
  listLisConnectors,
  revokeLisConnector,
} from "@/domain/lis/lis-connector-admin.service";

const createSchema = z.object({ name: z.string().min(2).max(80) });

@Controller()
export class AdminLisConnectorsController {
  @UseGuards(ClinicApiGuard)
  @Get("api/admin/lis-connectors")
  @HttpCode(200)
  async list(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const connectors = await listLisConnectors(session.organizationId);
      const held = await listInboundHeld(session.organizationId);
      return { connectors, heldQueue: held };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-connectors")
  @HttpCode(200)
  async create(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const parsed = createSchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      return createLisConnectorPending({
        organizationId: session.organizationId,
        name: parsed.data.name,
        createdByUserId: session.userId,
      });
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/admin/lis-connectors/:id/revoke")
  @HttpCode(200)
  async revoke(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_CONNECTOR_ADMIN);
      if (denied) return denied;
      const { id } = httpReq.params;
      await revokeLisConnector(session.organizationId, id, session.userId);
      return { ok: true };
    });
  }
}