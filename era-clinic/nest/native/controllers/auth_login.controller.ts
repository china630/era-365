import { Controller, Get, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  sendJson,
  withClinicPublicHttp,
} from "../../bridge";
import {
  authenticateUnifiedIndustryStaffLogin,
  describeLoginHostBinding,
  finishUnifiedStaffLoginCookies,
  runWithSatelliteTenant,
  satelliteRuntimeConfig,
  staffLoginFailureJsonBody,
} from "@era/satellite-kit";
import { CLINIC_SATELLITE_KEY } from "@/lib/clinic-satellite-key";
import { expressKitHeaders } from "../../express-kit-headers";
import { jsonOk } from "@/lib/api-utils";
import { permissionsForUser } from "@/lib/auth/clinic-permission.service";
import { getEnabledPresets } from "@/domain/settings/settings.service";
import { PRESETS_COOKIE, serializePresetsCookie } from "@/domain/presets/preset-cookie";
import { prisma } from "@/lib/prisma";
import { recordUserLogin } from "@/domain/auth/user-login.service";

@Controller()
export class AuthLoginController {

  @Post("api/auth/login")
  @HttpCode(200)
  async post_0(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    await withClinicPublicHttp(httpReq, async () => {
    try {
    const headers = expressKitHeaders(httpReq);
    const auth = await authenticateUnifiedIndustryStaffLogin({
      headers,
      body: httpReq.body,
      prisma,
      isShared: satelliteRuntimeConfig().deploymentTopology === "SHARED",
      satelliteKey: CLINIC_SATELLITE_KEY,
    });
    if (!auth.ok) {
      sendJson(httpRes, staffLoginFailureJsonBody(auth), auth.status); return;
    }
    const user = auth.user;
    const organizationId = auth.organizationId;

    return runWithSatelliteTenant({ organizationId }, async () => {
    try {
    const { ensureSystemClinicRoles } = await import(
      "@/lib/auth/ensure-system-clinic-roles"
    );
    await ensureSystemClinicRoles(prisma, organizationId);
    const { ensureClinicCatalogIfEmpty } = await import(
      "@/domain/catalog/ensure-clinic-catalog-from-templates"
    );
    await ensureClinicCatalogIfEmpty(prisma, organizationId);

    const permissions = await permissionsForUser(user.id);
    await recordUserLogin(
      { id: user.id, organizationId, login: user.login },
      headers,
    );
    const enabledPresets = await getEnabledPresets();
    const res = jsonOk({
      user: {
        id: auth.orchestratorUserId,
        login: user.login,
        fullName: user.fullName,
        role: user.role.code,
        organizationId,
      },
      enabledPresets,
    });
    const publicBody = await finishUnifiedStaffLoginCookies({
      res: httpRes,
      service: CLINIC_SATELLITE_KEY,
      orchestratorUserId: auth.orchestratorUserId,
      sessionVersion: auth.sessionVersion,
      session: {
        login: user.login,
        email: user.email ?? undefined,
        role: user.role.code,
        fullName: user.fullName,
        organizationId,
        permissions,
      },
      jsonBody: res.body as Record<string, unknown>,
      headers,
      loginBody: httpReq.body,
    });
    httpRes.cookie(PRESETS_COOKIE, serializePresetsCookie(enabledPresets), {
      httpOnly: false,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30 * 1000,
    });
    sendJson(httpRes, publicBody, res.status); return;
    } catch (err) {
      console.error("[auth/login] tenant bootstrap failed", organizationId, err);
      sendJson(
        httpRes,
        {
          error: "Login could not finish clinic bootstrap",
          code: "LOGIN_BOOTSTRAP_FAILED",
        },
        500,
      );
    }
    });
    } catch (err) {
      console.error("[auth/login] failed", err);
      sendJson(
        httpRes,
        { error: "Login failed", code: "LOGIN_FAILED" },
        500,
      );
    }
  
        });
  }

  @Get("api/auth/login")
  @HttpCode(200)
  async get_1(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    await withClinicPublicHttp(httpReq, async () => {
    sendJson(httpRes, describeLoginHostBinding(expressKitHeaders(httpReq)), 200); return;

        });
  }
}
