/** PIN session: switch among assigned outlets after PIN re-entry (spec 27.5.3). */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import {
  orchestratorStaffAuthClientFromEnv,
  resolveLinkedStaffUserByCpEmployment,
  rosterPinSessionPrincipal,
  signSatelliteSession,
  verifyRosterPinWithOrchestrator,
} from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { findOutletById } from "@/lib/outlet.service";
import { hasStaffOutletAccess } from "@/lib/staff-outlet-access.service";
import { OUTLET_COOKIE } from "@/lib/outlet-session";
import { effectiveRolePermissions, pinRoleToCode } from "@/lib/auth/permissions";
import { findPinRoleByCode } from "@/lib/fnb-roles";
import { ensureFnbSystemRoles, findActiveOutletForMe } from "@/lib/fnb-auth.service";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { resolveFnbEdition } from "@/lib/auth/ensure-system-fnb-roles";
import {
  pinMatches,
  recordStaffPinFailure,
  clearStaffPinFailures,
} from "@/lib/labor-pin";
import { authCookieName } from "@era/satellite-kit";
import {
  enterFnbStaff,
  fnbNestSession,
  cookieSeconds,
  nestHeader,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";
import { capabilitiesFromOutletRow } from "@/lib/outlet-capabilities";

const PIN_FAIL_LIMIT = 5;
const PIN_LOCK_MS = 5 * 60 * 1000;

const schema = z.object({
  outletId: z.string().min(1),
  pin: z.string().min(4).max(8),
});

@Controller()
export class AuthPinSwitchOutletController {
  @Post("api/auth/pin/switch-outlet")
  @HttpCode(200)
  async post(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        if (!session?.pin) {
          return sendJson(httpRes, { error: "Forbidden" }, 403);
        }
        const body = schema.parse(httpReq.body);
        const organizationId = session.organizationId?.trim();
        const staffId = session.sub?.trim();
        if (!organizationId || !staffId) {
          return sendJson(httpRes, { error: "Unauthorized" }, 401);
        }

        const staff = await prisma.staffRoster.findFirst({
          where: { id: staffId, organizationId, active: true },
        });
        if (!staff) {
          return sendJson(httpRes, { error: "INVALID_LOGIN_OR_PIN" }, 401);
        }
        if (staff.pinLockedUntil && staff.pinLockedUntil.getTime() > Date.now()) {
          return sendJson(httpRes, { error: "PIN_LOCKED" }, 429);
        }

        const outlet = await findOutletById(body.outletId.trim());
        if (!outlet?.active || outlet.organizationId !== organizationId) {
          return sendJson(httpRes, { error: "Outlet not found" }, 404);
        }

        const allowed = await hasStaffOutletAccess(organizationId, staffId, outlet.id);
        if (!allowed) {
          await pinMatches(null, body.pin);
          return sendJson(httpRes, { error: "INVALID_LOGIN_OR_PIN" }, 401);
        }

        const linkedUser = await resolveLinkedStaffUserByCpEmployment(
          prisma,
          organizationId,
          staff.cpEmploymentId,
        );
        if (!linkedUser) {
          return sendJson(httpRes, { error: "INVALID_LOGIN_OR_PIN" }, 401);
        }
        const client = orchestratorStaffAuthClientFromEnv();
        const pinOk = await verifyRosterPinWithOrchestrator({
          client,
          organizationId,
          linkedUser,
          pin: body.pin,
        });
        if (!pinOk) {
          const fails = staff.pinFailCount + 1;
          await recordStaffPinFailure(
            staff.id,
            fails,
            fails >= PIN_FAIL_LIMIT ? new Date(Date.now() + PIN_LOCK_MS) : null,
          );
          return sendJson(
            httpRes,
            { error: fails >= PIN_FAIL_LIMIT ? "PIN_LOCKED" : "INVALID_LOGIN_OR_PIN" },
            fails >= PIN_FAIL_LIMIT ? 429 : 401,
          );
        }

        await clearStaffPinFailures(staff.id);
        const profile = await getFnbOrgProfile(organizationId);
        const edition = resolveFnbEdition(profile.edition);
        await ensureFnbSystemRoles(organizationId, edition);
        const roleCode = pinRoleToCode(staff.pinRole);
        const role = await findPinRoleByCode(organizationId, roleCode);
        const permissions = role
          ? effectiveRolePermissions(role.code, role.permissionsJson, edition)
          : session.permissions ?? [];

        const { sessionSub, sessionLogin } = rosterPinSessionPrincipal({
          rosterStaffId: staff.id,
          rosterStaffCode: staff.staffCode,
          linkedUser,
        });

        const token = await signSatelliteSession({
          sub: sessionSub,
          sid: session.sid,
          login: sessionLogin,
          role: roleCode,
          fullName: staff.fullName,
          organizationId,
          permissions,
          pin: true,
          outletId: outlet.id,
        });

        cookieSeconds(httpRes, authCookieName(), token, 60 * 60 * 8);
        cookieSeconds(httpRes, OUTLET_COOKIE, outlet.id, 60 * 60 * 24 * 30);

        const row = await findActiveOutletForMe(outlet.id, organizationId);
        return sendJson(httpRes, {
          ok: true,
          outletId: outlet.id,
          outlet: row
            ? {
                id: row.id,
                code: row.code,
                name: row.name,
                capabilities: capabilitiesFromOutletRow(row),
              }
            : null,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}