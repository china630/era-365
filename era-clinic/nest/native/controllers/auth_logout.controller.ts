import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { sendJson, withClinicHttp } from "../../bridge";
import {
  expressCookieReader,
  expressKitHeaders,
  handleSatelliteStaffLogoutRequest,
  satelliteStaffAccessCookieName,
} from "@era/satellite-kit";
import { jsonOk } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import { loadClinicSessionUser } from "@/lib/api-utils";

@Controller()
export class AuthLogoutController {
  @Post("api/auth/logout")
  @HttpCode(200)
  async post_0(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    await withClinicHttp(httpReq, async () => {
      const res = jsonOk({ ok: true });
      await handleSatelliteStaffLogoutRequest({
        res: httpRes,
        service: "industry_clinic",
        prisma,
        cookies: expressCookieReader(httpReq),
        headers: expressKitHeaders(httpReq),
        cookieName: satelliteStaffAccessCookieName("industry_clinic"),
        loadUser: loadClinicSessionUser,
      });
      sendJson(httpRes, res.body, res.status);
    });
  }
}