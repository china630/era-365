import { Controller, Delete, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { z } from 'zod';
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { createGuestPreference, deleteGuestPreference, listGuestPreferences } from '@/lib/services/guest-crm.service';

const schema = z.object({
  preference: z.string().min(1),
  note: z.string().optional(),
  importance: z.string().optional(),
  department: z.string().optional(),
});


@Controller()
@UseGuards(HotelStaffGuard)
export class GuestsIdPreferencesController {
  @Get("api/guests/:id/preferences")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_READ);
    const { id } = httpReq.params;
    return serialize(await listGuestPreferences(id));
  
    });
    }

  @Post("api/guests/:id/preferences")
  @HttpCode(200)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const { id } = httpReq.params;
    const body = schema.parse(httpReq.body);
    return serialize(await createGuestPreference(id, body));
  
    });
    }

  @Delete("api/guests/:id/preferences")
  @HttpCode(200)
  delete_2(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const { id } = httpReq.params;
    const rowId = requestUrl.searchParams.get('id');
    if (!rowId) throw new Error('id required');
    await deleteGuestPreference(rowId, id);
    return { ok: true };
  
    });
    }
}
