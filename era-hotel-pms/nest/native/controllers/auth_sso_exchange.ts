import { Controller, HttpCode, HttpException, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  consumeSsoSignatureOnce,
  finishUnifiedStaffLoginCookies,
  orchestratorStaffAuthClientFromEnv,
  resolveOrchestratorStaffUserIdByEmail,
  resolveVerifiedSsoFinanceRole,
  runInSatelliteTenant,
  ssoExchangeBodySchema,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { remapPermissionList } from "@/lib/auth/hotel-permission-rename";
import { prisma } from "@/lib/prisma";
import { getUserPermissions, recordUserLogin } from "@/lib/services/user.service";
import { provisionSsoFinanceUser } from "@/lib/services/hotel-auth.service";
import { nestHeader, sendJson, sendRouteError, withHotelPublicHttp } from "../../bridge";

/**
 * SEC-SSO-02/01: Orchestrator mints HMAC (v2/v3); replay guard via consumeSsoSignatureOnce.
 */

@Controller()
export class AuthSsoExchangeController {
  @Post("api/auth/sso/exchange")
  @HttpCode(200)
  async post_0(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    try {
      await withHotelPublicHttp(httpReq, async () => {
      const body = ssoExchangeBodySchema.parse(httpReq.body);
      if (body.expiresAt < Math.floor(Date.now() / 1000)) {
        throw new HttpException({ error: "SSO token expired" }, 401);
      }

      const financeRole = resolveVerifiedSsoFinanceRole({
        email: body.email,
        organizationId: body.organizationId,
        expiresAt: body.expiresAt,
        signature: body.signature,
        financeRole: body.financeRole,
        jti: body.jti,
      });
      if (!financeRole) {
        throw new HttpException({ error: "Invalid SSO signature" }, 401);
      }
      if (!consumeSsoSignatureOnce(body.signature, body.expiresAt)) {
        throw new HttpException({ error: "SSO ticket already used" }, 401);
      }

      const organizationId = body.organizationId;
      const isOwner =
        financeRole === "BUSINESS_OWNER" || body.financeRole === "BUSINESS_OWNER";

      await runInSatelliteTenant(organizationId, async () => {
      const provisioned = await provisionSsoFinanceUser({
        organizationId,
        email: body.email,
        fullName: body.fullName,
        financeRole,
      });
      if (!provisioned.ok) {
        throw new HttpException({ error: "System role missing after ensure" }, 500);
      }

      const { user, isPlatformSuperAdmin, email } = provisioned;
      if (!user) {
        throw new HttpException({ error: "SSO user provisioning failed" }, 500);
      }

      await recordUserLogin(
        { id: user.id, organizationId, login: user.login },
        { headers: { get: (name: string) => nestHeader(httpReq, name) } },
      );

      const orchStaff = await resolveOrchestratorStaffUserIdByEmail(
        orchestratorStaffAuthClientFromEnv(),
        body.email,
      );
      const localRow = await prisma.user.findUnique({ where: { id: user.id } });
      if (
        localRow?.controlPlaneUserId &&
        localRow.controlPlaneUserId !== orchStaff.userId
      ) {
        throw new HttpException({ error: "Invalid SSO signature" }, 401);
      }
      if (localRow && !localRow.controlPlaneUserId) {
        await prisma.user.update({
          where: { id: localRow.id },
          data: {
            controlPlaneUserId: orchStaff.userId,
            sessionVersion: orchStaff.sessionVersion,
          },
        });
      }

      const permissions = await getUserPermissions(user);
      const permList = permissions.length ? remapPermissionList(permissions) : undefined;
      const publicBody = await finishUnifiedStaffLoginCookies({
        res: httpRes,
        service: SAT_STAFF_SERVICE,
        orchestratorUserId: orchStaff.userId,
        sessionVersion: orchStaff.sessionVersion,
        session: {
          login: user.login,
          email,
          role: user.role.code,
          fullName: user.fullName,
          organizationId,
          permissions: permList,
          isOwner: isOwner || undefined,
        },
        jsonBody: {
          user: {
            id: orchStaff.userId,
            login: user.login,
            fullName: user.fullName,
            role: user.role.code,
            organizationId,
            isPlatformSuperAdmin,
            financeRole,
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
}