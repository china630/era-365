import { Controller, HttpCode, Delete, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { deleteEventStaffAssignment, listEventStaffAssignments, upsertEventStaffAssignment } from '@/lib/services/event-order.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { requireHotelModule } from '@/lib/hotel-module-gate';
const upsertSchema = z.object({
  id: z.string().uuid().optional(),
  role: z.string().min(1),
  staffName: z.string().min(1),
  shiftStart: z.coerce.date().optional(),
  shiftEnd: z.coerce.date().optional(),
  status: z.enum(['PLANNED', 'DONE', 'CANCELLED']).optional(),
  notes: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class BanquetsIdStaffController {
  @Get("api/banquets/:id/staff")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.BANQUETS_READ);
    await requireHotelModule('hotel_banquets', session.organizationId);
    const { id } = httpReq.params;
    return serialize(await listEventStaffAssignments(id));
    });
  }

  @Post("api/banquets/:id/staff")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.BANQUETS_WRITE);
    await requireHotelModule('hotel_banquets', session.organizationId);
    const { id } = httpReq.params;
    const body = upsertSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    return serialize(await upsertEventStaffAssignment({ ...body, banquetEventId: id }));
    });
  }

  @Delete("api/banquets/:id/staff")
  @HttpCode(200)
  delete_2(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.BANQUETS_WRITE);
    await requireHotelModule('hotel_banquets', session.organizationId);
    const url = requestUrl;
    const assignmentId = url.searchParams.get('assignmentId');
    if (!assignmentId) throw new Error('assignmentId query param required');
    await deleteEventStaffAssignment(assignmentId);
    return { deleted: true };
    });
  }
}
