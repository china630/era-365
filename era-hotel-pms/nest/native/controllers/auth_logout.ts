import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  expressCookieReader,
  expressKitHeaders,
  handleSatelliteStaffLogoutRequest,
  satelliteStaffAccessCookieName,
} from "@era/satellite-kit";
import { sendJson, runWithStaffTenantIfPresent } from "../../bridge";

@Controller()
export class AuthLogoutController {
  @Post("api/auth/logout")
  @HttpCode(200)
  async post_0(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    await runWithStaffTenantIfPresent(httpReq, async () => {
      await handleSatelliteStaffLogoutRequest({
        res: httpRes,
        service: "industry_hotel_pms",
        cookies: expressCookieReader(httpReq),
        headers: expressKitHeaders(httpReq),
        cookieName: satelliteStaffAccessCookieName("industry_hotel_pms"),
      });
      sendJson(httpRes, { ok: true }, 200);
    });
  }
}