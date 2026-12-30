import { Controller, Get, Req, Res } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { Public } from "../auth/decorators/public.decorator";
import { ServiceAuthException } from "../common/auth/service-auth.decorator";
import { parseMaintenanceBypassCookie } from "./maintenance-bypass";
import { sendMaintenanceForwardAuthDenied } from "./forward-auth-response";

@ApiTags("internal")
@Controller("v1/internal/maintenance")
export class InternalMaintenanceController {
  /** Traefik forwardAuth — validates signed bypass cookie. */
  @Public()
  @ServiceAuthException("Traefik forwardAuth signed cookie, not service bearer")
  @Get("forward-auth")
  forwardAuth(@Req() req: Request, @Res() res: Response): void {
    const cookieHeader = req.headers.cookie ?? "";
    const match = /(?:^|;\s*)era_maint_bypass=([^;]+)/.exec(cookieHeader);
    const payload = parseMaintenanceBypassCookie(match?.[1]);
    if (!payload) {
      sendMaintenanceForwardAuthDenied(req, res);
      return;
    }
    res.status(200).send("ok");
  }
}