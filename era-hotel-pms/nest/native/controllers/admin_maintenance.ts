import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from "zod";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { createMaintenanceWorkOrder, listMaintenanceWorkOrders } from "@/lib/services/housekeeping.service";

const createSchema = z.object({
  roomId: z.string().nullable().optional(),
  title: z.string().min(1).max(200).default("Maintenance"),
  reportedBy: z.string().nullable().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class AdminMaintenanceController {
  @Get("api/admin/maintenance")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    return await listMaintenanceWorkOrders();
  
    });
    }

  @Post("api/admin/maintenance")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.HOUSEKEEPING_MANAGE);
    const body = createSchema.parse(httpReq.body);
    const wo = await createMaintenanceWorkOrder(body);
    return wo;
  
    });
    }
}
