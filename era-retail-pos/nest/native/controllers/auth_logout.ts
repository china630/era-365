/** Lifted from nest/generated/auth_logout.ts. Domain body unchanged. */
import { Controller, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  expressCookieReader,
  expressKitHeaders,
  handleSatelliteStaffLogoutRequest,
  satelliteStaffAccessCookieName,
} from "@era/satellite-kit";
import { enterRetailStaff, retailNestSession, nestHeader, nestQuery, readNestForm, rejectMissingAgency, runWithRetailTenant, runWithStaffTenantIfPresent, sendBytes, sendJson, cookieSeconds, sendRouteError } from "../../bridge";

@Controller()
export class AuthLogoutController {
  @Post("api/auth/logout")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      await runWithStaffTenantIfPresent(httpReq, async () => {
        await handleSatelliteStaffLogoutRequest({
          res: httpRes,
          service: "industry_retail",
          cookies: expressCookieReader(httpReq),
          headers: expressKitHeaders(httpReq),
          cookieName: satelliteStaffAccessCookieName("industry_retail"),
        });
        sendJson(httpRes, { ok: true }, 200);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}