import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { handleSatelliteStaffRefreshRequest , prismaStaffUserSubOrControlPlane } from "@era/satellite-kit";
import { CLINIC_SATELLITE_KEY } from "@/lib/clinic-satellite-key";
import { prisma } from "@/lib/prisma";
import { permissionsForUser } from "@/lib/auth/clinic-permission.service";
import { sendJson, withClinicOptionalStaffHttp } from "../../bridge";
@Controller()
export class AuthRefreshController {
  @Post("api/auth/refresh")
  @HttpCode(200)
  async post(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    await withClinicOptionalStaffHttp(httpReq, async () => {
      const out = await handleSatelliteStaffRefreshRequest({
        req: httpReq,
        res: httpRes,
        service: CLINIC_SATELLITE_KEY,
        loadUserForRefresh: async (sub, organizationId) => {
          if (!organizationId) return null;
          const row = await prisma.user.findFirst({
            where: {
              organizationId,
              ...prismaStaffUserSubOrControlPlane(sub),
            },
            include: { role: true },
          });
          if (!row || row.status !== "ACTIVE") return null;
          const permissions = await permissionsForUser(row.id);
          const sessionSub = row.controlPlaneUserId ?? row.id;
          return {
            id: row.id,
            sessionVersion: row.sessionVersion,
            active: true,
            sessionPayload: {
              sub: sessionSub,
              login: row.login,
              email: row.email ?? undefined,
              role: row.role.code,
              fullName: row.fullName,
              organizationId,
              permissions,
            },
          };
        },
      });
      if (!out.ok) {
        sendJson(httpRes, out.body, out.status);
        return;
      }
      sendJson(httpRes, out.body, 200);
    });
  }
}