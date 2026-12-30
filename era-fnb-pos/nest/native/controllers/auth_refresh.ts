import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { handleSatelliteStaffRefreshRequest , prismaStaffUserSubOrControlPlane } from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { resolveFnbEdition } from "@/lib/auth/ensure-system-fnb-roles";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { ALL_PERMISSIONS, effectiveRolePermissions } from "@/lib/auth/permissions";
import { hasFnbPermissionBypass } from "@/lib/auth/permission-check";
import { prisma } from "@/lib/prisma";
import { runWithStaffTenantIfPresent, sendJson, sendRouteError } from "../../bridge";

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
            const profile = await getFnbOrgProfile(organizationId);
            const edition = resolveFnbEdition(profile.edition);
            const bypass = hasFnbPermissionBypass({
              login: row.login,
              email: row.email ?? undefined,
              role: row.role.code,
              isOwner: false,
            });
            const permissions = bypass
              ? [...ALL_PERMISSIONS]
              : effectiveRolePermissions(
                  row.role.code,
                  row.role.permissionsJson,
                  edition,
                );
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
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}