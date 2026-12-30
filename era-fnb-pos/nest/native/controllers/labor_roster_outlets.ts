import { Controller, Get, HttpCode, Put, Param, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import {
  describeStaffOutletRegistryAlignment,
  listAssignedStaffOutletIds,
  mergeOutletIdsKeepingDisabledAssignments,
} from "@/lib/staff-outlet-access.service";
import {
  fetchCpFnbRegistryOpsCodes,
  replaceStaffOutletsOnCp,
} from "@/lib/cp-fnb-staff-outlet.client";
import { resolveStaffOutletActor } from "@/lib/labor-staff-outlet-actor";
import { countStaffOpenChecksAtOutlets } from "@/lib/staff-outlet-open-checks";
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
  confirmOpenChecks: z.boolean().optional(),
});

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

        const assignedIds = await listAssignedStaffOutletIds(staff.organizationId, staff.id);
        const activeOutlets = await listActiveOutlets();
        const activeIds = new Set(activeOutlets.map((o) => o.id));
        const disabledAssigned = await prisma.outlet.findMany({
          where: {
            organizationId: staff.organizationId,
            active: false,
            id: { in: assignedIds },
          },
        });
        const outlets = [
          ...activeOutlets,
          ...disabledAssigned.filter((o) => !activeIds.has(o.id)),
        ];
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

        const actor = await resolveStaffOutletActor(
          session,
          staff.cpEmploymentId,
          staff.organizationId,
        );
        if ("error" in actor) {
          return sendJson(httpRes, { error: actor.error }, actor.status);
        }

        const mergedOutletIds = await mergeOutletIdsKeepingDisabledAssignments(
          staff.organizationId,
          staff.id,
          body.outletIds,
        );

        const outlets = await prisma.outlet.findMany({
          where: { id: { in: mergedOutletIds } },
        });
        const outletById = new Map(outlets.map((o) => [o.id, o]));
        const codes: string[] = [];
        for (const id of mergedOutletIds) {
          const row = outletById.get(id);
          if (!row) {
            return sendJson(httpRes, { error: "Outlet not found" }, 404);
          }
          codes.push(row.code);
        }
        let primaryId = body.primaryOutletId ?? mergedOutletIds[0]!;
        let primary = outletById.get(primaryId);
        if (!primary?.active) {
          const activePrimary = mergedOutletIds.find((id) => outletById.get(id)?.active);
          if (!activePrimary) {
            return sendJson(httpRes, { error: "Primary outlet not found" }, 404);
          }
          primaryId = activePrimary;
          primary = outletById.get(primaryId);
        }
        if (!primary) {
          return sendJson(httpRes, { error: "Primary outlet not found" }, 404);
        }

        const beforeIds = await listAssignedStaffOutletIds(staff.organizationId, staff.id);
        const removedIds = beforeIds.filter((id) => !mergedOutletIds.includes(id));
        if (removedIds.length > 0) {
          const openChecks = await countStaffOpenChecksAtOutlets(
            staff.organizationId,
            { staffCode: staff.staffCode, fullName: staff.fullName },
            removedIds,
          );
          if (openChecks > 0 && body.confirmOpenChecks !== true) {
            return sendJson(
              httpRes,
              {
                warning: "OPEN_CHECKS_FOR_STAFF_AT_REMOVED_OUTLET",
                openChecks,
                requiresConfirm: true,
              },
              200,
            );
          }
        }

        await replaceStaffOutletsOnCp({
          employmentId: staff.cpEmploymentId,
          outletCodes: codes,
          primaryOutletCode: primary.code,
          actorEmploymentId: actor.actorEmploymentId,
          elevated: actor.canManageAll,
        });

        await recordFbAudit(
          { userId: session?.sub, request: { headers: { get: (n) => nestHeader(httpReq, n) } } },
          "StaffRoster",
          staff.id,
          "STAFF_OUTLETS_UPDATE",
          {
            added: mergedOutletIds.filter((id) => !beforeIds.includes(id)),
            removed: removedIds,
            primaryOutletId: primary.id,
            outletIds: mergedOutletIds,
          },
        );

        const refreshed = await prisma.staffRoster.findFirst({
          where: { id: staff.id },
          select: { outletId: true },
        });
        const assignedIds = await listAssignedStaffOutletIds(staff.organizationId, staff.id);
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