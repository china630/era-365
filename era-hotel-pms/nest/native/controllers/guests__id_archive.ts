import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { createGuestArchiveFile, listGuestArchiveFiles } from '@/lib/services/guest-crm.service';

const schema = z.object({
  title: z.string().min(1),
  docType: z.string().min(1),
  mimeType: z.string().optional(),
  sizeBytes: z.number().int().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class GuestsIdArchiveController {
  @Get("api/guests/:id/archive")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_READ);
    const { id } = httpReq.params;
    return serialize(await listGuestArchiveFiles(id));
  
    });
    }

  @Post("api/guests/:id/archive")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    return serialize(await createGuestArchiveFile(id, body));
  
    });
    }
}
