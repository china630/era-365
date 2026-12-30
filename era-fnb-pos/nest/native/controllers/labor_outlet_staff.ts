import { Controller, Get, HttpCode, Param, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { hasFnbPermissionBypass } from "@/lib/auth/permission-check";
import { replaceStaffOutletsOnCp } from "@/lib/cp-fnb-staff-outlet.client";
import { listActiveStaffOutletIds } from "@/lib/staff-outlet-access.service";
import { recordFbAudit } from "@/lib/satellite-audit";
import { enterFnbStaff, fnbNestSession, nestHeader, runWithFnbTenant, sendJson, sendRouteError } from "../../bridge";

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
          where: { outletId, outlet: { active: true } },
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
          },
          orderBy: [{ isPrimary: "desc" }, { staff: { fullName: "asc" } }],
        });
        return sendJson(httpRes, {
          outletId: outlet.id,
          outletName: outlet.name,
          outletCode: outlet.code,
          staff: rows
            .filter((r) => r.staff.active)
            .map((r) => ({
              staffId: r.staff.id,
              staffCode: r.staff.staffCode,
              fullName: r.staff.fullName,
              pinRole: r.staff.pinRole,
              isPrimary: r.isPrimary,
              cpLinked: Boolean(r.staff.cpEmploymentId),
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
            const assignedIds = await listActiveStaffOutletIds(staff.organizationId, staff.id);
            const outlets = await prisma.outlet.findMany({
              where: { id: { in: body.outletIds }, active: true },
            });
            const byId = new Map(outlets.map((o) => [o.id, o]));
            let nextIds = new Set(assignedIds);
            if (body.action === "assign") {
              for (const id of body.outletIds) nextIds.add(id);
            } else {
              for (const id of body.outletIds) nextIds.delete(id);
            }
            if (nextIds.size === 0) {
              results.push({ staffId, ok: false, error: "AT_LEAST_ONE_OUTLET" });
              continue;
            }
            const codes = [...nextIds].map((id) => byId.get(id)?.code ?? null);
            const resolved = await prisma.outlet.findMany({
              where: { id: { in: [...nextIds] } },
            });
            const codeList = resolved.map((o) => o.code);
            const primary =
              body.primaryOutletId && nextIds.has(body.primaryOutletId)
                ? resolved.find((o) => o.id === body.primaryOutletId)?.code
                : resolved[0]?.code;
            if (!primary) {
              results.push({ staffId, ok: false, error: "PRIMARY_REQUIRED" });
              continue;
            }
            await replaceStaffOutletsOnCp({
              employmentId: staff.cpEmploymentId,
              outletCodes: codeList,
              primaryOutletCode: primary,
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