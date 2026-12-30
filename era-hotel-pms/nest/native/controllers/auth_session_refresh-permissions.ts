import { Controller, HttpCode, HttpException, Post, Req, Res, UseGuards } from "@nestjs/common";
import type { Request, Response } from "express";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import {
  satelliteStaffRefreshCookieName,
  setSatelliteStaffSessionCookies,
  signSatelliteRefreshToken,
  signSatelliteSession,
} from "@era/satellite-kit";
import { readCookieHeader } from "@era/satellite-kit/nest";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { remapPermissionList } from "@/lib/auth/hotel-permission-rename";
import { loadUserWithRole } from "@/lib/services/hotel-auth.service";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";

/** Re-sign JWT from current Role.permissionsJson so page middleware matches DB. */

@Controller()
@UseGuards(HotelStaffGuard)
export class AuthSessionRefreshPermissionsController {
  @Post("api/auth/session/refresh-permissions")
  @HttpCode(200)
  post_0(
    @Req() httpReq: Request,
    @Res({ passthrough: true }) httpRes: Response,
    @Staff() session: SatelliteStaffSessionPayload,
  ) {
    return withHotelTenant(session, async () => {
      if (!session) throw new HttpException({ error: "Unauthorized" }, 401);

      const user = await loadUserWithRole(session.sub, session.organizationId);
      if (!user) throw new HttpException({ error: "Unauthorized" }, 401);

      const isOwner = session.isOwner === true || user.role.code === "BUSINESS_OWNER";
      const permissions = session.permissions ?? [];
      const sessionVersion = user.sessionVersion ?? 0;
      const accessToken = await signSatelliteSession({
        sub: session.sub,
        sid: session.sid,
        login: session.login || user.login,
        role: user.role.code,
        fullName: session.fullName || user.fullName,
        email: session.email ?? user.email ?? undefined,
        organizationId: session.organizationId,
        sessionVersion,
        permissions: permissions.length ? remapPermissionList(permissions) : undefined,
        isOwner: isOwner || undefined,
      });
      const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
      const cookieHeader = httpReq.headers.cookie ?? "";
      let refreshToken = readCookieHeader(cookieHeader)[refreshName];
      if (!refreshToken) {
        refreshToken = await signSatelliteRefreshToken({
          sub: session.sub,
          organizationId: session.organizationId,
          sessionVersion,
          ...(session.sid?.trim() ? { sid: session.sid.trim() } : {}),
        });
      }
      setSatelliteStaffSessionCookies(httpRes, SAT_STAFF_SERVICE, {
        accessToken,
        refreshToken,
      });
      return { ok: true, permissions };
    });
  }
}
