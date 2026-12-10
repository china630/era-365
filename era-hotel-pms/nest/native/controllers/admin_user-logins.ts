import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { serialize } from '@/lib/serialize';
import { assertPermission } from '@/lib/auth/require';
import { PERMISSIONS } from '@/lib/auth/permissions';
import { listUserLogins } from '@/lib/services/user.service';

@Controller()
@UseGuards(HotelStaffGuard)
export class AdminUserLoginsController {
  @Get("api/admin/user-logins")
  @HttpCode(200)
  get_0(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    return withHotelTenant(session, async () => {

  
    assertPermission(session, PERMISSIONS.USERS_MANAGE);
    const url = requestUrl;
    const rows = await listUserLogins({
      q: url.searchParams.get('q') ?? undefined,
      from: url.searchParams.get('from') ?? undefined,
      to: url.searchParams.get('to') ?? undefined,
    });
    return serialize(
        rows.map((row) => ({
          id: row.id,
          login: row.login,
          fullName: row.user.fullName,
          ipAddress: row.ipAddress,
          userAgent: row.userAgent,
          createdAt: row.createdAt,
        })),
      );
  
    });
    }
}
