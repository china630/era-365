import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { sendJson, withClinicPublicHttp } from "../../bridge";
import {
  expressCookieReader,
  expressKitHeaders,
  handleSatelliteStaffLogoutRequest,
  satelliteStaffAccessCookieName,
} from "@era/satellite-kit";
import { jsonOk } from "@/lib/api-utils";

@Controller()
export class AuthLogoutController {
  @Post("api/auth/logout")
  @HttpCode(200)
  async post_0(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    await withClinicPublicHttp(httpReq, async () => {
      await handleSatelliteStaffLogoutRequest({
        res: httpRes,
        service: "industry_clinic",
        cookies: expressCookieReader(httpReq),
        headers: expressKitHeaders(httpReq),
        cookieName: satelliteStaffAccessCookieName("industry_clinic"),
      });
      sendJson(httpRes, jsonOk({ ok: true }).body, 200);
    });
  }
}