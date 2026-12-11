import { Controller, HttpException, HttpCode, Get, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { requireHotelModule } from '@/lib/hotel-module-gate';
import { createServiceRequest, listServiceRequests } from '@/lib/services/service-work-order.service';
const createSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  category: z.string().optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH']).optional(),
  source: z.enum(['GUEST', 'STAFF', 'RECURRING']).optional(),
  roomId: z.string().uuid().optional(),
  location: z.string().optional(),
  reportedBy: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class ServiceRequestsController {
  @Get("api/service/requests")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    if (!session) throw new HttpException({ error: 'Unauthorized' }, 401);
    await requireHotelModule('hotel_service', session.organizationId);
    const url = requestUrl;
    const status = url.searchParams.get('status') ?? undefined;
    const rows = await listServiceRequests(status);
    return rows;
    });
  }

  @Post("api/service/requests")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    if (!session) throw new HttpException({ error: 'Unauthorized' }, 401);
    await requireHotelModule('hotel_service', session.organizationId);
    const body = createSchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
    const row = await createServiceRequest(body);
    return row;
    });
  }
}
