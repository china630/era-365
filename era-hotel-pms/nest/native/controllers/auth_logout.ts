import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { cookieSeconds, runWithStaffTenantIfPresent } from "../../bridge";

const COOKIE_NAME = process.env.AUTH_COOKIE_NAME ?? "era_session";

@Controller()
export class AuthLogoutController {
  @Post("api/auth/logout")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: true }) httpRes: Response) {
    return runWithStaffTenantIfPresent(httpReq, async () => {
      cookieSeconds(httpRes, COOKIE_NAME, "", 0);
      return { ok: true };
    });
  }
}
