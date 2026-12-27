import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { finishSatelliteStaffLogout } from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { hotelNestSession, runWithStaffTenantIfPresent } from "../../bridge";
import { prisma } from "@/lib/prisma";

@Controller()
export class AuthLogoutController {
  @Post("api/auth/logout")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: true }) httpRes: Response) {
    return runWithStaffTenantIfPresent(httpReq, async () => {
      let sessionSub: string | undefined;
      try {
        const staff = await hotelNestSession(httpReq);
        sessionSub = staff.session.sub;
      } catch {
        sessionSub = undefined;
      }
      await finishSatelliteStaffLogout({
        res: httpRes,
        service: SAT_STAFF_SERVICE,
        prisma,
        sessionSub,
      });
      return { ok: true };
    });
  }
}
