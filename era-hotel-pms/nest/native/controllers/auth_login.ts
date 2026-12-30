import { Controller, HttpCode, HttpException, Get, Post, Req, Res } from "@nestjs/common";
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
import { remapPermissionList } from "@/lib/auth/hotel-permission-rename";
import { getUserPermissions, recordUserLogin } from "@/lib/services/user.service";
import { prisma } from "@/lib/prisma";
import { completeStaffLoginAfterAuth } from "@/lib/services/hotel-auth.service";
import { nestHeader, sendJson, withHotelOptionalStaffHttp, withHotelPublicHttp, sendRouteError } from "../../bridge";

@Controller()
export class AuthLoginController {
  @Post("api/auth/login")
  @HttpCode(200)
  async post_0(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    try {
      await withHotelOptionalStaffHttp(httpReq, async () => {
        const auth = await authenticateUnifiedIndustryStaffLogin({
          headers: { get: (name: string) => nestHeader(httpReq, name) },
          body: httpReq.body,
          prisma,
          isShared: satelliteRuntimeConfig().deploymentTopology === "SHARED",
          satelliteKey: SAT_STAFF_SERVICE,
        });
        if (!auth.ok) {
          sendJson(httpRes, staffLoginFailureJsonBody(auth), auth.status);
          return;
        }
        await runInSatelliteTenant(auth.organizationId, async () => {
          const organizationId = auth.organizationId;

          const refreshed = await completeStaffLoginAfterAuth(auth.user.id, organizationId);
          if (!refreshed || refreshed.status !== "ACTIVE") {
            throw new HttpException({ error: "Invalid credentials" }, 401);
          }
          await recordUserLogin(
            { id: refreshed.id, organizationId, login: refreshed.login },
            { headers: { get: (name: string) => nestHeader(httpReq, name) } },
          );

          const permissions = await getUserPermissions(refreshed);
          const permList = permissions.length ? remapPermissionList(permissions) : undefined;
          const publicBody = await finishUnifiedStaffLoginCookies({
            headers: { get: (name: string) => nestHeader(httpReq, name) },
            loginBody: httpReq.body,
            res: httpRes,
            service: SAT_STAFF_SERVICE,
            orchestratorUserId: auth.orchestratorUserId,
            sessionVersion: auth.sessionVersion,
            session: {
              login: refreshed.login,
              email: refreshed.email ?? undefined,
              role: refreshed.role.code,
              fullName: refreshed.fullName,
              organizationId,
              permissions: permList,
            },
            jsonBody: {
              user: {
                id: auth.orchestratorUserId,
                login: refreshed.login,
                fullName: refreshed.fullName,
                role: refreshed.role.code,
                organizationId,
                permissions,
              },
            },
          });
          sendJson(httpRes, publicBody, 200);
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Get("api/auth/login")
  @HttpCode(200)
  async get_1(@Req() httpReq: Request) {
    return withHotelPublicHttp(httpReq, async () => {
      return describeLoginHostBinding({ get: (name: string) => nestHeader(httpReq, name) });
    });
  }
}