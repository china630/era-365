import { Controller, HttpCode, HttpException, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { consumeSsoSignatureOnce, resolveVerifiedSsoFinanceRole, ssoExchangeBodySchema, signSatelliteSession } from "@era/satellite-kit";
import { remapPermissionList } from "@/lib/auth/hotel-permission-rename";
import { isPlatformSuperAdminUser } from "@/lib/auth/platform-super-admin";
import { recordUserLogin, userPermissions } from "@/lib/services/user.service";
import { provisionSsoFinanceUser } from "@/lib/services/hotel-auth.service";
import { cookieSeconds, nestHeader, runWithStaffTenantIfPresent } from "../../bridge";

const COOKIE_NAME = process.env.AUTH_COOKIE_NAME ?? "era_session";

/**
 * SEC-SSO-02/01: Orchestrator mints HMAC (v2/v3); replay guard via consumeSsoSignatureOnce.
 */

@Controller()
export class AuthSsoExchangeController {
  @Post("api/auth/sso/exchange")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: true }) httpRes: Response) {
    return runWithStaffTenantIfPresent(httpReq, async () => {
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

      const permissions = userPermissions(user);
      const token = await signSatelliteSession({
        sub: user.id,
        login: user.login,
        role: user.role.code,
        fullName: user.fullName,
        email,
        organizationId,
        permissions: permissions.length ? remapPermissionList(permissions) : undefined,
        isOwner: isOwner || undefined,
      });

      cookieSeconds(httpRes, COOKIE_NAME, token, 60 * 60 * 8);
      return {
        user: {
          id: user.id,
          login: user.login,
          fullName: user.fullName,
          role: user.role.code,
          organizationId,
          isPlatformSuperAdmin,
          financeRole,
          permissions,
        },
        token,
      };
    });
  }
}
