import { Controller, Get, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { createGuestSchema } from '@/lib/guest-input';
import { createGuest, listGuests } from '@/lib/services/guest.service';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';




@Controller()
@UseGuards(HotelStaffGuard)
export class GuestsController {
  @Get("api/guests")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_READ);
    const params = requestUrl.searchParams;
    const q = params.get('q') ?? undefined;
    const pageRaw = params.get('page');
    const pageSizeRaw = params.get('pageSize');
    const result = await listGuests({
      q,
      page: pageRaw ? Number(pageRaw) : undefined,
      pageSize: pageSizeRaw ? Number(pageSizeRaw) : undefined,
      gender: params.get('gender') ?? undefined,
      nationality: params.get('nationality') ?? undefined,
      fin: params.get('fin') ?? undefined,
      passport: params.get('passport') ?? undefined,
      birthDateFrom: params.get('birthDateFrom') ?? undefined,
      birthDateTo: params.get('birthDateTo') ?? undefined,
      email: params.get('email') ?? undefined,
      phone: params.get('phone') ?? undefined,
      externalRef: params.get('externalRef') ?? undefined,
    });
    return serialize(result);
  
    });
    }

  @Post("api/guests")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.GUESTS_WRITE);
    const body = createGuestSchema.parse(httpReq.body);
    const guest = await createGuest(body);
    return serialize(guest);
  
    });
    }
}
