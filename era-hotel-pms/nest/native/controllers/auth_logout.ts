import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  finishSatelliteStaffLogout,
  readSatelliteStaffSession,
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
      const staff = await readSatelliteStaffSession({
        cookies: {
          get: (name: string) => {
            const v = httpReq.cookies?.[name];
            return typeof v === "string" ? { value: v } : undefined;
          },
        },
        headers: { get: (name: string) => httpReq.get(name) },
        cookieName: satelliteStaffAccessCookieName(SAT_STAFF_SERVICE),
        loadUser: loadHotelSessionUser,
      });
      await finishSatelliteStaffLogout({
        res: httpRes,
        service: SAT_STAFF_SERVICE,
        prisma,
        sessionSub: staff?.session?.sub,
      });
      return { ok: true };
    });
  }
}
