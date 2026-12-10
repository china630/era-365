import { Controller, HttpCode, Get, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { listShareRoomingQueue } from '@/lib/services/share-assignment.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';


@Controller()
@UseGuards(HotelStaffGuard)
export class FoShareRoomingQueueController {
  @Get("api/fo/share-rooming-queue")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");


  
    assertPermission(session, PERMISSIONS.RESERVATIONS_READ);
    const url = requestUrl;
    const roomTypeId = url.searchParams.get('roomTypeId') ?? undefined;
    const gender = url.searchParams.get('gender') as 'M' | 'F' | null;
    const limit = url.searchParams.get('limit');
    const rows = await listShareRoomingQueue({
      roomTypeId,
      gender: gender === 'M' || gender === 'F' ? gender : undefined,
      limit: limit ? Number(limit) : undefined,
    });
    return serialize(rows);
    });
  }
}
