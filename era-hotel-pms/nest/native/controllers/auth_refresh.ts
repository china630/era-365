import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { handleSatelliteStaffRefreshRequest , prismaStaffUserSubOrControlPlane } from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { remapPermissionList } from "@/lib/auth/hotel-permission-rename";
import { prisma } from "@/lib/prisma";
import { getUserPermissions } from "@/lib/services/user.service";
import { nestHeader, runWithStaffTenantIfPresent, sendJson } from "../../bridge";

@Controller()
export class AuthRefreshController {
  @Post("api/auth/refresh")
  @HttpCode(200)
  async post(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    await runWithStaffTenantIfPresent(httpReq, async () => {
      const out = await handleSatelliteStaffRefreshRequest({
        req: httpReq,
        res: httpRes,
        service: SAT_STAFF_SERVICE,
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
          const permissions = await getUserPermissions(row);
          const permList = permissions.length ? remapPermissionList(permissions) : undefined;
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
              permissions: permList,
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