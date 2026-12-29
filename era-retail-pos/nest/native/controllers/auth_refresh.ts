import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { handleSatelliteStaffRefreshRequest , prismaStaffUserSubOrControlPlane } from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";
import { grantsForUser } from "@/lib/auth/retail-permission.service";
import { prisma } from "@/lib/prisma";
import { nestHeader, runWithStaffTenantIfPresent, sendJson, sendRouteError } from "../../bridge";

@Controller()
export class AuthRefreshController {
  @Post("api/auth/refresh")
  @HttpCode(200)
  async post(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    try {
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
            const isOwner = row.role.code === OWNER_ROLE_CODE;
            const permissions = grantsForUser({
              login: row.login,
              email: row.email,
              role: row.role,
              isOwner,
            });
            return {
              id: row.id,
              sessionVersion: row.sessionVersion,
              active: true,
              sessionPayload: {
                login: row.login,
                email: row.email ?? undefined,
                role: row.role.code,
                fullName: row.fullName,
                organizationId,
                isOwner,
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
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}