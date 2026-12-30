/** Lifted from nest/generated/auth_login.ts. Domain body unchanged. */
import { Controller, Get, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  authenticateUnifiedIndustryStaffLogin,
  describeLoginHostBinding,
  finishUnifiedStaffLoginCookies,
  runInSatelliteTenant,
  satelliteRuntimeConfig,
  staffLoginFailureJsonBody,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-retail-roles";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";
import { grantsForUser } from "@/lib/auth/retail-permission.service";
import { getUserWithRoleById, recordStaffLogin } from "@/lib/retail-auth.service";
import { nestHeader, runWithStaffTenantIfPresent, sendJson, sendRouteError } from "../../bridge";

@Controller()
export class AuthLoginController {
  @Post("api/auth/login")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      await runWithStaffTenantIfPresent(httpReq, async () => {
        const auth = await authenticateUnifiedIndustryStaffLogin({
          headers: { get: (name: string) => nestHeader(httpReq, name) },
          body: httpReq.body,
          prisma,
          isShared: satelliteRuntimeConfig().deploymentTopology === "SHARED",
          satelliteKey: SAT_STAFF_SERVICE,
        });
        if (!auth.ok) {
          return sendJson(httpRes, staffLoginFailureJsonBody(auth), auth.status);
        }
        return runInSatelliteTenant(auth.organizationId, async () => {
          const organizationId = auth.organizationId;

          await ensureSystemRoles(prisma, organizationId);

          const user = await getUserWithRoleById(auth.user.id);
          if (!user) return sendJson(httpRes, { error: "Invalid credentials" }, 401);
          const isOwner = user.role.code === OWNER_ROLE_CODE;
          const permissions = grantsForUser({
            login: user.login,
            email: user.email,
            role: user.role,
            isOwner,
          });

          await recordStaffLogin({
            organizationId,
            userId: user.id,
            login: user.login,
            ipAddress: nestHeader(httpReq, "x-forwarded-for")?.split(",")[0]?.trim() || null,
            userAgent: nestHeader(httpReq, "user-agent"),
          });

          const publicBody = await finishUnifiedStaffLoginCookies({
            headers: { get: (name: string) => nestHeader(httpReq, name) },
            loginBody: httpReq.body,
            res: httpRes,
            service: SAT_STAFF_SERVICE,
            orchestratorUserId: auth.orchestratorUserId,
            sessionVersion: auth.sessionVersion,
            session: {
              login: user.login,
              email: user.email ?? undefined,
              role: user.role.code,
              fullName: user.fullName,
              organizationId,
              isOwner,
              permissions,
            },
            jsonBody: {
              user: {
                id: auth.orchestratorUserId,
                login: user.login,
                fullName: user.fullName,
                role: user.role.code,
                organizationId,
                permissions,
              },
            },
          });
          return sendJson(httpRes, publicBody, 200);
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Get("api/auth/login")
  @HttpCode(200)
  async get_1(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      await runWithStaffTenantIfPresent(httpReq, async () => {
        return sendJson(
          httpRes,
          describeLoginHostBinding({ get: (name: string) => nestHeader(httpReq, name) }),
        );
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}