import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { clearSatelliteStaffSessionCookies } from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { runWithStaffTenantIfPresent } from "../../bridge";

@Controller()
export class AuthLogoutController {
  @Post("api/auth/logout")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: true }) httpRes: Response) {
    return runWithStaffTenantIfPresent(httpReq, async () => {
      clearSatelliteStaffSessionCookies(httpRes, SAT_STAFF_SERVICE);
      return { ok: true };
    });
  }
}
