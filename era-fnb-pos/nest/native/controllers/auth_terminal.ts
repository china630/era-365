/** Lifted from nest/generated/auth_terminal.ts. Domain body unchanged. */
import { Controller, Get, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  authCookieName,
  expressCookieReader,
  expressKitHeaders,
  handleSatelliteStaffLogoutRequest,
  runWithSatelliteTenant,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { authenticateFnbStaffLogin, findLiveTerminalOutlet } from "@/lib/fnb-auth.service";
import { runFnbTerminalBindAfterAuth } from "@/lib/fnb-terminal-bind.flow";
import { readTerminalCookie, signTerminalCookie, TERMINAL_COOKIE, TERMINAL_MAX_MS, terminalCookieHeader } from "@/lib/terminal-cookie";
import { enterFnbStaff, fnbNestSession, nestHeader, nestQuery, readNestForm, rejectMissingAgency, runWithFnbTenant, runWithStaffTenantIfPresent, sendBytes, sendJson, cookieSeconds, sendRouteError } from "../../bridge";
import { resolveStaffAuthMode } from "@/lib/staff-auth-mode";

async function liveTerminal(request: { headers: { get(name: string): string | null } }) {
  const claims = readTerminalCookie(terminalCookieHeader(request));
  if (!claims) return null;
  return runWithSatelliteTenant({ organizationId: claims.organizationId }, async () => {
    const outlet = await findLiveTerminalOutlet(claims.outletId, claims.organizationId);
    if (!outlet) return null;
    if (outlet.terminalRevokedAt && outlet.terminalRevokedAt.getTime() >= claims.boundAt) {
      return null;
    }
    return { claims, outlet };
  });
}


@Controller()
export class AuthTerminalController {
  @Get("api/auth/terminal")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      const claims = readTerminalCookie(terminalCookieHeader({ headers: { get: (name: string) => nestHeader(httpReq, name) } }));
      if (!claims) {
        return sendJson(httpRes, { bound: false });
      }
      const live = await runWithSatelliteTenant({ organizationId: claims.organizationId }, async () => {
        const outlet = await findLiveTerminalOutlet(claims.outletId, claims.organizationId);
        if (!outlet) return null;
        if (outlet.terminalRevokedAt && outlet.terminalRevokedAt.getTime() >= claims.boundAt) {
          return null;
        }
        const staffAuthMode = await resolveStaffAuthMode({
          org: claims.organizationId,
          outlet: outlet.id,
        });
        return { claims, outlet, staffAuthMode };
      });
      if (!live) return sendJson(httpRes, { bound: false });
      return sendJson(httpRes, {
        bound: true,
        outletCode: live.outlet.code,
        outletName: live.outlet.name,
        staffAuthMode: live.staffAuthMode,
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/auth/terminal")
  @HttpCode(200)
  async post_1(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      const web = await (async () => {
        return runWithStaffTenantIfPresent(httpReq, async () => {
      

  
    const raw = httpReq.body as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object") {
      return sendJson(httpRes, { error: "Invalid JSON" }, 400);
    }
    const outletId =
      typeof raw.outletId === "string" ? raw.outletId.trim() : "";
    const auth = await authenticateFnbStaffLogin({
      headers: { get: (name) => nestHeader(httpReq, name) },
      body: raw,
    });
    if (!auth.ok) return sendJson(httpRes, { error: auth.error }, auth.status);
    const flow = await runFnbTerminalBindAfterAuth({ auth, outletId });
    if (flow.kind === "error") {
      return sendJson(httpRes, { error: flow.error }, flow.status);
    }
    if (flow.kind === "needOutlet") {
      return sendJson(httpRes, { needOutlet: true, outlets: flow.outlets });
    }
  const organizationId = auth.organizationId;
    const boundAt = Date.now();
    const token = signTerminalCookie({
      organizationId,
      outletId: flow.outlet.id,
      boundAt,
    });
    await handleSatelliteStaffLogoutRequest({
      res: httpRes,
      service: SAT_STAFF_SERVICE,
      cookies: expressCookieReader(httpReq),
      headers: expressKitHeaders(httpReq),
    });
    cookieSeconds(httpRes, authCookieName(), "", 0);
    cookieSeconds(httpRes, TERMINAL_COOKIE, token, Math.floor(TERMINAL_MAX_MS / 1000));
    return sendJson(httpRes, {
      bound: true,
      outletCode: flow.outlet.code,
      outletName: flow.outlet.name,
    });
  
        });
      })();
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}