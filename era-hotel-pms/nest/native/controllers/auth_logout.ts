import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  expressCookieReader,
  expressKitHeaders,
  handleSatelliteStaffLogoutRequest,
  satelliteStaffAccessCookieName,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { runWithStaffTenantIfPresent } from "../../bridge";
import { prisma } from "@/lib/prisma";
import { loadHotelSessionUser } from "@/lib/auth/session";

@Controller()
export class AuthLogoutController {
  @Post("api/auth/logout")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: true }) httpRes: Response) {
    return runWithStaffTenantIfPresent(httpReq, async () => {
      await handleSatelliteStaffLogoutRequest({
        res: httpRes,
        service: SAT_STAFF_SERVICE,
        prisma,
        cookies: expressCookieReader(httpReq),
        headers: expressKitHeaders(httpReq),
        cookieName: satelliteStaffAccessCookieName(SAT_STAFF_SERVICE),
        loadUser: loadHotelSessionUser,
      });
      return { ok: true };
    });
  }
}