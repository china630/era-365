/** Lifted from nest/generated/auth_sso_exchange.ts. Domain body unchanged. */
import { Controller, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  consumeSsoSignatureOnce,
  executeSatelliteSsoExchange,
  finishUnifiedStaffLoginCookies,
  orchestratorStaffAuthClientFromEnv,
  resolveOrchestratorStaffUserIdByEmail,
  resolveVerifiedSsoFinanceRole,
  runInSatelliteTenant,
  ssoExchangeBodySchema,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { prisma } from "@/lib/prisma";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-retail-roles";
import { OWNER_ROLE_CODE } from "@/lib/auth/permission-check";
import { grantsForUser } from "@/lib/auth/retail-permission.service";
import { getUserWithRoleById } from "@/lib/retail-auth.service";
import { nestHeader, runWithStaffTenantIfPresent, sendJson, sendRouteError } from "../../bridge";

/**
 * SEC-SSO-02 + SEC-SSO-01: HMAC role bind + one-time signature consume.
 */

@Controller()
export class AuthSsoExchangeController {
  @Post("api/auth/sso/exchange")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      await runWithStaffTenantIfPresent(httpReq, async () => {
        const body = ssoExchangeBodySchema.parse(httpReq.body);
        if (body.expiresAt < Math.floor(Date.now() / 1000)) {
          return sendJson(httpRes, { error: "SSO token expired" }, 401);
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
          return sendJson(httpRes, { error: "Invalid SSO signature" }, 401);
        }
        if (!consumeSsoSignatureOnce(body.signature, body.expiresAt)) {
          return sendJson(httpRes, { error: "SSO ticket already used" }, 401);
        }

        return runInSatelliteTenant(body.organizationId, async () => {
          await ensureSystemRoles(prisma, body.organizationId);

          const { user } = await executeSatelliteSsoExchange({ ...body, financeRole }, prisma);

          const dbUser = await getUserWithRoleById(user.id);
          if (!dbUser) return sendJson(httpRes, { error: "SSO user missing" }, 500);

          const isOwner = user.isOwner === true || dbUser.role.code === OWNER_ROLE_CODE;
          const permissions = grantsForUser({
            login: dbUser.login,
            email: body.email,
            role: dbUser.role,
            isOwner,
          });

          const orchStaff = await resolveOrchestratorStaffUserIdByEmail(
            orchestratorStaffAuthClientFromEnv(),
            body.email,
          );
          const localRow = await prisma.user.findUnique({ where: { id: dbUser.id } });
          if (
            localRow?.controlPlaneUserId &&
            localRow.controlPlaneUserId !== orchStaff.userId
          ) {
            return sendJson(httpRes, { error: "Invalid SSO signature" }, 401);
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

          const publicBody = await finishUnifiedStaffLoginCookies({
            res: httpRes,
            service: SAT_STAFF_SERVICE,
            orchestratorUserId: orchStaff.userId,
            sessionVersion: orchStaff.sessionVersion,
            session: {
              login: user.login,
              email: body.email,
              role: dbUser.role.code,
              roles: user.roles,
              fullName: user.fullName,
              organizationId: body.organizationId,
              isOwner,
              financeRole: user.financeRole,
              permissions,
            },
            jsonBody: {
              user: {
                ...user,
                id: orchStaff.userId,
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
}