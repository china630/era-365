import { Controller, Get, HttpCode, Param, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { replaceStaffOutletsOnCp } from "@/lib/cp-fnb-staff-outlet.client";
import {
  listAssignedStaffOutletIds,
  mergeOutletIdsKeepingDisabledAssignments,
} from "@/lib/staff-outlet-access.service";
import { resolveStaffOutletActor } from "@/lib/labor-staff-outlet-actor";
import { recordFbAudit } from "@/lib/satellite-audit";
import {
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const bulkSchema = z.object({
  staffIds: z.array(z.string().min(1)).min(1),
  outletIds: z.array(z.string().min(1)).min(1),
  action: z.enum(["assign", "revoke"]),
  primaryOutletId: z.string().min(1).optional(),
});

@Controller()
export class LaborOutletStaffController {
  @Get("api/labor/outlets/:outletId/staff")
  @HttpCode(200)
  async listForOutlet(
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
    @Param("outletId") outletId: string,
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
        const outlet = await prisma.outlet.findFirst({ where: { id: outletId } });
        if (!outlet) return sendJson(httpRes, { error: "Not found" }, 404);
        const rows = await prisma.staffOutletAccess.findMany({
          where: { outletId, organizationId: outlet.organizationId },
          include: {
            staff: {
              select: {
                id: true,
                staffCode: true,
                fullName: true,
                pinRole: true,
                active: true,
                cpEmploymentId: true,
              },
            },
            outlet: { select: { active: true, name: true } },
          },
          orderBy: [{ isPrimary: "desc" }, { staff: { fullName: "asc" } }],
        });
        const staffIds = rows.map((r) => r.staff.id);
        const otherByStaff = new Map<string, string[]>();
        if (staffIds.length > 0) {
          const otherRows = await prisma.staffOutletAccess.findMany({
            where: {
              staffId: { in: staffIds },
              outletId: { not: outletId },
              outlet: { active: true },
            },
            include: { outlet: { select: { name: true, code: true } } },
          });
          for (const row of otherRows) {
            const list = otherByStaff.get(row.staffId) ?? [];
            list.push(row.outlet.name);
            otherByStaff.set(row.staffId, list);
          }
        }
        return sendJson(httpRes, {
          outletId: outlet.id,
          outletName: outlet.name,
          outletCode: outlet.code,
          outletActive: outlet.active,
          staff: rows
            .filter((r) => r.staff.active)
            .map((r) => ({
              staffId: r.staff.id,
              staffCode: r.staff.staffCode,
              fullName: r.staff.fullName,
              pinRole: r.staff.pinRole,
              isPrimary: r.isPrimary,
              cpLinked: Boolean(r.staff.cpEmploymentId),
              assignmentKind: r.isPrimary ? "primary" : "additional",
              otherOutlets: otherByStaff.get(r.staff.id) ?? [],
              outletDisabled: !r.outlet.active,
            })),
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/labor/staff-outlets/bulk")
  @HttpCode(200)
  async bulk(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [PERMISSIONS.STAFF_OUTLETS_MANAGE]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const body = bulkSchema.parse(httpReq.body);
        const results: Array<{ staffId: string; ok: boolean; error?: string }> = [];
        for (const staffId of body.staffIds) {
          try {
            const staff = await prisma.staffRoster.findFirst({ where: { id: staffId } });
            if (!staff?.cpEmploymentId) {
              results.push({ staffId, ok: false, error: "NOT_LINKED_TO_CP" });
              continue;
            }
            const actor = await resolveStaffOutletActor(
              session,
              staff.cpEmploymentId,
              staff.organizationId,
            );
            if ("error" in actor) {
              results.push({ staffId, ok: false, error: actor.error });
              continue;
            }
            let assignedIds = await listAssignedStaffOutletIds(staff.organizationId, staff.id);
            let nextIds = new Set(assignedIds);
            if (body.action === "assign") {
              for (const id of body.outletIds) nextIds.add(id);
            } else {
              for (const id of body.outletIds) nextIds.delete(id);
            }
            const merged = await mergeOutletIdsKeepingDisabledAssignments(
              staff.organizationId,
              staff.id,
              [...nextIds],
            );
            const mergedIds = merged;
            if (mergedIds.length === 0) {
              results.push({ staffId, ok: false, error: "AT_LEAST_ONE_OUTLET" });
              continue;
            }
            const resolved = await prisma.outlet.findMany({
              where: { id: { in: mergedIds } },
            });
            const outletById = new Map(resolved.map((o) => [o.id, o]));
            const codeList: string[] = [];
            for (const id of mergedIds) {
              const row = outletById.get(id);
              if (row) codeList.push(row.code);
            }
            if (codeList.length === 0) {
              results.push({ staffId, ok: false, error: "AT_LEAST_ONE_OUTLET" });
              continue;
            }
            const activePrimary = mergedIds.find((id) => outletById.get(id)?.active);
            if (!activePrimary) {
              results.push({ staffId, ok: false, error: "AT_LEAST_ONE_ACTIVE_OUTLET" });
              continue;
            }
            let primaryId =
              body.primaryOutletId && mergedIds.includes(body.primaryOutletId)
                ? body.primaryOutletId
                : activePrimary;
            let primary = outletById.get(primaryId);
            if (!primary?.active) {
              primaryId = activePrimary;
              primary = outletById.get(primaryId);
            }
            if (!primary) {
              results.push({ staffId, ok: false, error: "PRIMARY_REQUIRED" });
              continue;
            }
            await replaceStaffOutletsOnCp({
              employmentId: staff.cpEmploymentId,
              outletCodes: codeList,
              primaryOutletCode: primary.code,
              actorEmploymentId: actor.actorEmploymentId,
              elevated: actor.canManageAll,
            });
            results.push({ staffId, ok: true });
          } catch (err) {
            results.push({
              staffId,
              ok: false,
              error: err instanceof Error ? err.message : "FAILED",
            });
          }
        }
        await recordFbAudit(
          { userId: session?.sub, request: { headers: { get: (n) => nestHeader(httpReq, n) } } },
          "StaffOutletAccess",
          "bulk",
          "STAFF_OUTLETS_BULK",
          body,
        );
        return sendJson(httpRes, { results });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}