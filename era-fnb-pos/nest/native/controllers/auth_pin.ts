/** Lifted from nest/generated/auth_pin.ts. Domain body unchanged. */
import { Controller, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import {
  authCookieName,
  enterSatelliteTenant,
  orchestratorStaffAuthClientFromEnv,
  resolveLinkedStaffUserByCpEmployment,
  rosterPinSessionPrincipal,
  signSatelliteSession,
  verifyRosterPinWithOrchestrator,
} from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import {
  clearStaffPinFailures,
  findActiveStaffByIdForOrg,
  pinMatches,
  recordStaffPinFailure,
} from "@/lib/labor-pin";
import { resolveActiveStaffByLogin } from "@/lib/staff-roster-login";
import { ensurePinClockInForStaff } from "@/lib/pin-clock-in";
import { assertPinLoginQuota } from "@/lib/fnb-quota";
import { resolveFnbEdition } from "@/lib/auth/ensure-system-fnb-roles";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { effectiveRolePermissions, pinRoleToCode } from "@/lib/auth/permissions";
import { findPinRoleByCode } from "@/lib/fnb-roles";
import { ensureFnbSystemRoles, findOutletForPinLogin } from "@/lib/fnb-auth.service";
import { OUTLET_COOKIE } from "@/lib/outlet-session";
import { readTerminalCookie, terminalCookieHeader } from "@/lib/terminal-cookie";
import { nestHeader, runWithStaffTenantIfPresent, sendJson, cookieSeconds, sendRouteError } from "../../bridge";

const PIN_FAIL_LIMIT = 5;
const PIN_LOCK_MS = 5 * 60 * 1000;

const schema = z
  .object({
    staffId: z.string().min(1).optional(),
    login: z.string().min(1).max(80).optional(),
    pin: z.string().min(4).max(8),
  })
  .refine((v) => Boolean(v.staffId?.trim() || v.login?.trim()), {
    message: "login or staffId required",
  });

async function denyInvalidPin(staff: { id: string; pinFailCount: number } | null, pin: string) {
  await pinMatches(null, pin);
  if (!staff) return { locked: false as const };
  const fails = staff.pinFailCount + 1;
  await recordStaffPinFailure(
    staff.id,
    fails,
    fails >= PIN_FAIL_LIMIT ? new Date(Date.now() + PIN_LOCK_MS) : null,
  );
  return { locked: fails >= PIN_FAIL_LIMIT };
}

@Controller()
export class AuthPinController {
  @Post("api/auth/pin")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      await runWithStaffTenantIfPresent(httpReq, async () => {
        const raw = terminalCookieHeader({
          headers: { get: (name: string) => nestHeader(httpReq, name) },
        });
        const terminal = readTerminalCookie(raw);
        if (!terminal) return sendJson(httpRes, { error: "TERMINAL_REQUIRED" }, 401);

        const body = schema.parse(httpReq.body);
        const ip =
          nestHeader(httpReq, "x-forwarded-for")?.split(",")[0]?.trim() ||
          nestHeader(httpReq, "x-real-ip") ||
          "unknown";
        assertPinLoginQuota(ip);

        enterSatelliteTenant({ organizationId: terminal.organizationId });
        const outlet = await findOutletForPinLogin(
          terminal.outletId,
          terminal.organizationId,
        );
        if (
          !outlet ||
          (outlet.terminalRevokedAt && outlet.terminalRevokedAt.getTime() >= terminal.boundAt)
        ) {
          return sendJson(httpRes, { error: "TERMINAL_REQUIRED" }, 401);
        }

        const profile = await getFnbOrgProfile(terminal.organizationId);
        const edition = resolveFnbEdition(profile.edition);
        await ensureFnbSystemRoles(terminal.organizationId, edition);

        let staff = null as Awaited<ReturnType<typeof findActiveStaffByIdForOrg>> | null;
        if (body.staffId?.trim()) {
          staff = await findActiveStaffByIdForOrg(body.staffId.trim(), terminal.organizationId);
        } else if (body.login?.trim()) {
          const resolved = await resolveActiveStaffByLogin(
            terminal.organizationId,
            body.login,
          );
          if (!resolved.ok) {
            const denied = await denyInvalidPin(null, body.pin);
            if (resolved.reason === "AMBIGUOUS") {
              return sendJson(httpRes, { error: "LOGIN_AMBIGUOUS" }, 409);
            }
            return sendJson(
              httpRes,
              { error: denied.locked ? "PIN_LOCKED" : "INVALID_LOGIN_OR_PIN" },
              denied.locked ? 429 : 401,
            );
          }
          staff = resolved.staff;
        }

        if (!staff || staff.outletId !== outlet.id) {
          const denied = await denyInvalidPin(staff, body.pin);
          return sendJson(
            httpRes,
            { error: denied.locked ? "PIN_LOCKED" : "INVALID_LOGIN_OR_PIN" },
            denied.locked ? 429 : 401,
          );
        }
        if (staff.pinLockedUntil && staff.pinLockedUntil.getTime() > Date.now()) {
          return sendJson(httpRes, { error: "PIN_LOCKED" }, 429);
        }
        const linkedUser = await resolveLinkedStaffUserByCpEmployment(
          prisma,
          terminal.organizationId,
          staff.cpEmploymentId,
        );
        if (!linkedUser) {
          const denied = await denyInvalidPin(staff, body.pin);
          return sendJson(
            httpRes,
            { error: denied.locked ? "PIN_LOCKED" : "INVALID_LOGIN_OR_PIN" },
            denied.locked ? 429 : 401,
          );
        }
        const client = orchestratorStaffAuthClientFromEnv();
        const pinOk = await verifyRosterPinWithOrchestrator({
          client,
          organizationId: terminal.organizationId,
          linkedUser,
          pin: body.pin,
        });
        if (!pinOk) {
          const denied = await denyInvalidPin(staff, body.pin);
          return sendJson(
            httpRes,
            { error: denied.locked ? "PIN_LOCKED" : "INVALID_LOGIN_OR_PIN" },
            denied.locked ? 429 : 401,
          );
        }

        await clearStaffPinFailures(staff.id);
        await ensurePinClockInForStaff({
          organizationId: terminal.organizationId,
          staffCode: staff.staffCode,
          outletId: outlet.id,
        });

        const { sessionSub, sessionLogin } = rosterPinSessionPrincipal({
          rosterStaffId: staff.id,
          rosterStaffCode: staff.staffCode,
          linkedUser,
        });

        const roleCode = pinRoleToCode(staff.pinRole);
        const role = await findPinRoleByCode(terminal.organizationId, roleCode);
        const permissions = role
          ? effectiveRolePermissions(role.code, role.permissionsJson, edition)
          : [];
        const sessionOutletId = outlet.id;

        const token = await signSatelliteSession({
          sub: sessionSub,
          login: sessionLogin,
          role: roleCode,
          fullName: staff.fullName,
          organizationId: terminal.organizationId,
          permissions,
          pin: true,
          outletId: sessionOutletId,
        });
        cookieSeconds(httpRes, authCookieName(), token, 60 * 60 * 8);
        cookieSeconds(httpRes, OUTLET_COOKIE, sessionOutletId, 60 * 60 * 24 * 30);
        return sendJson(httpRes, {
          user: {
            id: staff.id,
            login: sessionLogin,
            fullName: staff.fullName,
            role: roleCode,
            organizationId: terminal.organizationId,
            outletId: sessionOutletId,
            pin: true,
            permissions,
          },
          token,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}