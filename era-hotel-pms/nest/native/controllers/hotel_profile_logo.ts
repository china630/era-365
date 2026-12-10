import { Controller, HttpException, HttpCode, Delete, Get, Post, Req, UseGuards, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { readNestForm, sendBytes, sendJson } from "../../bridge";
import { serialize } from '@/lib/serialize';
import { assertAnyPermission, assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { deleteHotelLogo, readHotelLogo, saveHotelLogo } from '@/lib/services/hotel-letterhead.service';
import { resolveCpLetterheadLocks } from '@/lib/services/cp-letterhead-locks';


@Controller()
@UseGuards(HotelStaffGuard)
export class HotelProfileLogoController {
  @Get("api/hotel/profile/logo")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertAnyPermission(session, [
      PERMISSIONS.HOTEL_PROFILE,
      PERMISSIONS.REPORTS_READ,
      PERMISSIONS.RESERVATIONS_READ,
    ]);
    const logo = await readHotelLogo();
    if (!logo) return sendJson(httpRes, { error: 'Logo not set' }, 404);
    return sendBytes(httpRes, Buffer.from(logo.buffer), { 'Content-Type': logo.mimeType, 'Cache-Control': 'no-store' });
    });
  }

  @Post("api/hotel/profile/logo")
  @HttpCode(201)
  post_1(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOTEL_PROFILE);
    const locks = await resolveCpLetterheadLocks();
    if (locks.logo) {
      throw new HttpException({ error: 
        'Logo is managed on the Control Plane organization profile' }, 400);
    }
    const form = await readNestForm(httpReq);
    const file = form.get('file');
    if (!(file instanceof File)) throw new HttpException({ error: 'file required' }, 400);
    const profile = await saveHotelLogo({
      buffer: Buffer.from(await file.arrayBuffer()),
      mimeType: file.type,
    });
    return serialize(profile);
    });
  }

  @Delete("api/hotel/profile/logo")
  @HttpCode(200)
  delete_2(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {


  
    assertPermission(session, PERMISSIONS.HOTEL_PROFILE);
    const locks = await resolveCpLetterheadLocks();
    if (locks.logo) {
      throw new HttpException({ error: 
        'Logo is managed on the Control Plane organization profile' }, 400);
    }
    return serialize(await deleteHotelLogo());
    });
  }
}
