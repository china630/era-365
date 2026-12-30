import { Controller, Get, HttpCode, Put, Param, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { hasFnbPermissionBypass } from "@/lib/auth/permission-check";
import {
  describeStaffOutletRegistryAlignment,
  listActiveStaffOutletIds,
} from "@/lib/staff-outlet-access.service";
import {
  fetchCpFnbRegistryOpsCodes,
  replaceStaffOutletsOnCp,
} from "@/lib/cp-fnb-staff-outlet.client";
import { findUserWithRoleById } from "@/lib/fnb-auth.service";
import { PERMISSIONS as P } from "@/lib/auth/permissions";
import { listActiveOutlets } from "@/lib/outlet.service";
import { recordFbAudit } from "@/lib/satellite-audit";
import {
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const putSchema = z.object({
  outletIds: z.array(z.string().min(1)).min(1),
  primaryOutletId: z.string().min(1).optional(),
});

async function resolveManagerStaffId(
  session: Awaited<ReturnType<typeof fnbNestSession>>,
): Promise<string | null> {
  if (!session) return null;
  if (session.pin === true) return session.sub?.trim() ?? null;
  if (!session.sub) return null;
  const user = await prisma.user.findFirst({
    where: { id: session.sub },
    select: { cpEmploymentId: true },
  });
  if (!user?.cpEmploymentId) return null;
  const roster = await prisma.staffRoster.findFirst({
    where: { cpEmploymentId: user.cpEmploymentId },
    select: { id: true },
  });
  return roster?.id ?? null;
}

@Controller()
export class LaborRosterOutletsController {
  @Get("api/labor/roster/:staffId/outlets")
  @HttpCode(200)
  async getOutlets(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
    @Param("staffId") staffId: string,
  ) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.LABOR_ROSTER_READ,
          PERMISSIONS.STAFF_OUTLETS_MANAGE,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);

        const staff = await prisma.staffRoster.findFirst({
          where: { id: staffId },
        });
        if (!staff) return sendJson(httpRes, { error: "Not found" }, 404);

        const assignedIds = await listActiveStaffOutletIds(staff.organizationId, staff.id);
        const outlets = await listActiveOutlets();
        const registryOpsCodes = await fetchCpFnbRegistryOpsCodes(staff.organizationId);
        const registryAlignment = await describeStaffOutletRegistryAlignment(
          staff.organizationId,
          staff.id,
          registryOpsCodes,
        );
        const fnbOnlyAssignments = registryAlignment.filter(
          (r) => r.fnbOnly && assignedIds.includes(r.outletId),
        );
        return sendJson(httpRes, {
          staffId: staff.id,
          cpEmploymentId: staff.cpEmploymentId,
          primaryOutletId: staff.outletId,
          assignedOutletIds: assignedIds,
          fnbOnlyAssignments,
          registryAlignment,
          outlets: outlets.map((o) => ({
            id: o.id,
            code: o.code,
            name: o.name,
            active: o.active,
            commercialRegistryCode: o.commercialRegistryCode,
          })),
          syncStatusPath: "/api/labor/staff-outlets/sync-status",
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Put("api/labor/roster/:staffId/outlets")
  @HttpCode(200)
  async putOutlets(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
    @Param("staffId") staffId: string,
  ) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [PERMISSIONS.STAFF_OUTLETS_MANAGE]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);

        const body = putSchema.parse(httpReq.body);
        const staff = await prisma.staffRoster.findFirst({ where: { id: staffId } });
        if (!staff) return sendJson(httpRes, { error: "Not found" }, 404);
        if (!staff.cpEmploymentId) {
          return sendJson(httpRes, { error: "Staff is not linked to workforce employment" }, 422);
        }

        const bypass =
          session &&
          hasFnbPermissionBypass({
            login: session.login,
            role: session.role,
            isOwner: session.isOwner === true,
            pin: session.pin === true,
          });
        const canManageAll =
          bypass || (session?.permissions ?? []).includes(PERMISSIONS.OUTLETS_MANAGE);

        let actorEmploymentId: string | null = null;
        if (!canManageAll) {
          if (session?.pin === true) {
            const actorRoster = await prisma.staffRoster.findFirst({
              where: { id: session.sub?.trim() },
              select: { cpEmploymentId: true },
            });
            actorEmploymentId = actorRoster?.cpEmploymentId ?? null;
          } else if (session?.sub) {
            const user = await prisma.user.findFirst({
              where: {
                OR: [{ id: session.sub }, { controlPlaneUserId: session.sub }],
              },
              select: { cpEmploymentId: true },
            });
            actorEmploymentId = user?.cpEmploymentId ?? null;
          }
          if (!actorEmploymentId) {
            return sendJson(httpRes, { error: "Forbidden" }, 403);
          }
          const targetUser = await prisma.user.findFirst({
            where: { cpEmploymentId: staff.cpEmploymentId, organizationId: staff.organizationId },
            select: { id: true },
          });
          if (targetUser) {
            const withRole = await findUserWithRoleById(targetUser.id, staff.organizationId);
            if (withRole) {
              let perms: string[] = [];
              try {
                perms = JSON.parse(withRole.role.permissionsJson ?? "[]") as string[];
              } catch {
                perms = [];
              }
              if (
                withRole.role.code === "BUSINESS_OWNER" ||
                perms.includes(P.OUTLETS_MANAGE)
              ) {
                return sendJson(
                  httpRes,
                  { error: "Cannot change outlet assignments for an admin" },
                  403,
                );
              }
            }
          }
        }

        const outlets = await prisma.outlet.findMany({
          where: { id: { in: body.outletIds } },
        });
        const outletById = new Map(outlets.map((o) => [o.id, o]));
        const codes: string[] = [];
        for (const id of body.outletIds) {
          const row = outletById.get(id);
          if (!row?.active) {
            return sendJson(httpRes, { error: "Outlet not found" }, 404);
          }
          codes.push(row.code);
        }
        const primaryId = body.primaryOutletId ?? body.outletIds[0]!;
        const primary = outletById.get(primaryId);
        if (!primary) {
          return sendJson(httpRes, { error: "Primary outlet not found" }, 404);
        }

        const beforeIds = await listActiveStaffOutletIds(staff.organizationId, staff.id);
        const removedIds = beforeIds.filter((id) => !body.outletIds.includes(id));
        if (removedIds.length > 0) {
          const openChecks = await prisma.ticket.count({
            where: {
              organizationId: staff.organizationId,
              outletId: { in: removedIds },
              status: "OPEN",
            },
          });
          if (openChecks > 0) {
            return sendJson(
              httpRes,
              { error: "OPEN_CHECKS_AT_REMOVED_OUTLET", openChecks },
              409,
            );
          }
        }

        await replaceStaffOutletsOnCp({
          employmentId: staff.cpEmploymentId,
          outletCodes: codes,
          primaryOutletCode: primary.code,
          actorEmploymentId,
        });

        await recordFbAudit(
          { userId: session?.sub, request: { headers: { get: (n) => nestHeader(httpReq, n) } } },
          "StaffRoster",
          staff.id,
          "STAFF_OUTLETS_UPDATE",
          {
            added: body.outletIds.filter((id) => !beforeIds.includes(id)),
            removed: removedIds,
            primaryOutletId: primary.id,
            outletIds: body.outletIds,
          },
        );

        const refreshed = await prisma.staffRoster.findFirst({
          where: { id: staff.id },
          select: { outletId: true },
        });
        const assignedIds = await listActiveStaffOutletIds(staff.organizationId, staff.id);
        return sendJson(httpRes, {
          ok: true,
          assignedOutletIds: assignedIds,
          primaryOutletId: refreshed?.outletId ?? null,
        });
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Update failed";
      if (message.includes("ORCHESTRATOR_UNAVAILABLE")) {
        return sendJson(httpRes, { error: "SYNC_UNAVAILABLE" }, 503);
      }
      await sendRouteError(httpRes, err);
    }
  }
}