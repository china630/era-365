import { Controller, HttpCode, HttpException, Post, Req, Res, UseGuards } from "@nestjs/common";
import type { Request, Response } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { signSatelliteSession } from "@era/satellite-kit";
import { remapPermissionList } from "@/lib/auth/hotel-permission-rename";
import { loadUserWithRole } from "@/lib/services/hotel-auth.service";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";
import { cookieSeconds } from "../../bridge";

const COOKIE_NAME = process.env.AUTH_COOKIE_NAME ?? "era_session";

/** Re-sign JWT from current Role.permissionsJson so page middleware matches DB. */

@Controller()
@UseGuards(HotelStaffGuard)
export class AuthSessionRefreshPermissionsController {
  @Post("api/auth/session/refresh-permissions")
  @HttpCode(200)
  post_0(
    @Req() _httpReq: Request,
    @Res({ passthrough: true }) httpRes: Response,
    @Staff() session: SatelliteStaffSessionPayload,
  ) {
    return withHotelTenant(session, async () => {
      if (!session) throw new HttpException({ error: "Unauthorized" }, 401);

      const user = await loadUserWithRole(session.sub);
      if (!user) throw new HttpException({ error: "Unauthorized" }, 401);

      const isOwner = session.isOwner === true || user.role.code === "BUSINESS_OWNER";
      const permissions = session.permissions ?? [];
      const token = await signSatelliteSession({
        sub: session.sub,
        login: session.login || user.login,
        role: user.role.code,
        fullName: session.fullName || user.fullName,
        email: session.email ?? user.email ?? undefined,
        organizationId: session.organizationId,
        permissions: permissions.length ? remapPermissionList(permissions) : undefined,
        isOwner: isOwner || undefined,
      });

      cookieSeconds(httpRes, COOKIE_NAME, token, 60 * 60 * 8);
      return { ok: true, permissions };
    });
  }
}
