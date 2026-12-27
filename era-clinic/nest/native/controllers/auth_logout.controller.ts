import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  sendJson,
  withClinicHttp,
} from "../../bridge";
import { finishSatelliteStaffLogout } from "@era/satellite-kit";
import { jsonOk } from "@/lib/api-utils";
import { prisma } from "@/lib/prisma";
import { readClinicSession } from "../clinic-api.guard";

@Controller()
export class AuthLogoutController {

  @Post("api/auth/logout")
  @HttpCode(200)
  async post_0(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    await withClinicHttp(httpReq, async () => {
  const session = readClinicSession(httpReq);
  const res = jsonOk({ ok: true });
  await finishSatelliteStaffLogout({
    res: httpRes,
    service: "industry_clinic",
    prisma,
    sessionSub: session?.sub,
  });
  sendJson(httpRes, res.body, res.status); return;

        });
  }
}
