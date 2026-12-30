/** Lifted from nest/generated/auth_login.ts. Domain body unchanged. */
import { Controller, Get, Post, Put, Patch, Delete, HttpCode, Req, Res } from "@nestjs/common";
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
import {
  ensureFnbSystemRoles,
  findOutletForPinLogin,
  findUserWithRoleById,
  touchUserLastLogin,
} from "@/lib/fnb-auth.service";
import { readTerminalCookie, terminalCookieHeader } from "@/lib/terminal-cookie";
import { prisma } from "@/lib/prisma";
import { resolveFnbEdition } from "@/lib/auth/ensure-system-fnb-roles";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { ALL_PERMISSIONS, effectiveRolePermissions, ROLE_CODES } from "@/lib/auth/permissions";
import { hasFnbPermissionBypass } from "@/lib/auth/permission-check";
import { enterFnbStaff, fnbNestSession, nestHeader, nestQuery, readNestForm, rejectMissingAgency, runWithFnbTenant, runWithStaffTenantIfPresent, sendBytes, sendJson, cookieSeconds, sendRouteError } from "../../bridge";




@Controller()
export class AuthLoginController {
  @Post("api/auth/login")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      const web = await (async () => {
        return runWithStaffTenantIfPresent(httpReq, async () => {
      

  
    const auth = await authenticateUnifiedIndustryStaffLogin({
      headers: { get: (name) => nestHeader(httpReq, name) },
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

      const profile = await getFnbOrgProfile(organizationId);
      const edition = resolveFnbEdition(profile.edition);
      await ensureFnbSystemRoles(organizationId, edition);

      const refreshed = await findUserWithRoleById(auth.user.id);
      if (!refreshed || refreshed.status !== "ACTIVE") {
        return sendJson(httpRes, { error: "Invalid credentials" }, 401);
      }

      const passwordField =
        typeof (httpReq.body as { password?: unknown })?.password === "string"
          ? String((httpReq.body as { password: string }).password).trim()
          : "";
      const pinLike = /^\d{4,8}$/.test(passwordField);
      const bypassPre = hasFnbPermissionBypass({
        login: refreshed.login,
        email: refreshed.email ?? undefined,
        role: refreshed.role.code,
        isOwner: false,
      });
      const managerRole = refreshed.role.code === ROLE_CODES.MANAGER;
      if (pinLike && !bypassPre && !managerRole) {
        const raw = terminalCookieHeader({
          headers: { get: (name: string) => nestHeader(httpReq, name) },
        });
        const terminal = readTerminalCookie(raw);
        if (!terminal) {
          return sendJson(httpRes, { error: "TERMINAL_REQUIRED" }, 401);
        }
        const outlet = await findOutletForPinLogin(
          terminal.outletId,
          terminal.organizationId,
        );
        if (
          !outlet ||
          (outlet.terminalRevokedAt &&
            outlet.terminalRevokedAt.getTime() >= terminal.boundAt)
        ) {
          return sendJson(httpRes, { error: "TERMINAL_REQUIRED" }, 401);
        }
      }

      await touchUserLastLogin(refreshed.id);

      const bypass = hasFnbPermissionBypass({
        login: refreshed.login,
        email: refreshed.email ?? undefined,
        role: refreshed.role.code,
        isOwner: false,
      });
      const permissions = bypass
        ? [...ALL_PERMISSIONS]
        : effectiveRolePermissions(
            refreshed.role.code,
            refreshed.role.permissionsJson,
            edition,
          );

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
          permissions,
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
      return sendJson(httpRes, publicBody, 200);
    });
  
        });
      })();
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Get("api/auth/login")
  @HttpCode(200)
  async get_1(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      const web = await (async () => {
        return runWithStaffTenantIfPresent(httpReq, async () => {
      

  return sendJson(httpRes, describeLoginHostBinding({ get: (name) => nestHeader(httpReq, name) }));

        });
      })();
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
