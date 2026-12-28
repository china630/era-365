/** Lifted from nest/generated/auth_logout.ts. Domain body unchanged. */
import { Controller, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  expressCookieReader,
  expressKitHeaders,
  handleSatelliteStaffLogoutRequest,
  parseStaffLogoutTokenPinFlag,
  satelliteStaffAccessCookieName,
} from "@era/satellite-kit";
import { LOGIN_CHOICE_COOKIE, LOGIN_CHOICE_MAX_AGE_S, LOGIN_CHOICE_PASSWORD } from "@/lib/auth/login-choice";
import { enterFnbStaff, fnbNestSession, nestHeader, nestQuery, readNestForm, rejectMissingAgency, runWithFnbTenant, runWithStaffTenantIfPresent, sendBytes, sendJson, cookieSeconds, sendRouteError } from "../../bridge";

@Controller()
export class AuthLogoutController {
  @Post("api/auth/logout")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      await runWithStaffTenantIfPresent(httpReq, async () => {
        const pin = await parseStaffLogoutTokenPinFlag({
          cookies: expressCookieReader(httpReq),
          headers: expressKitHeaders(httpReq),
          cookieName: satelliteStaffAccessCookieName("industry_fnb_pos"),
        });
        await handleSatelliteStaffLogoutRequest({
          res: httpRes,
          service: "industry_fnb_pos",
          cookies: expressCookieReader(httpReq),
          headers: expressKitHeaders(httpReq),
          cookieName: satelliteStaffAccessCookieName("industry_fnb_pos"),
        });
        if (pin !== null) {
          const password = pin === false;
          cookieSeconds(
            httpRes,
            LOGIN_CHOICE_COOKIE,
            password ? LOGIN_CHOICE_PASSWORD : "",
            password ? LOGIN_CHOICE_MAX_AGE_S : 0,
          );
        }
        sendJson(httpRes, { ok: true, pin: pin === true }, 200);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}