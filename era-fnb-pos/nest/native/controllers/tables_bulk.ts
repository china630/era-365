/** POST api/tables/bulk — create many tables in one transaction. */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import {
  bulkCreatePosTables,
  findPosHallInOutlet,
  listPosTableCodesForOutlet,
  suggestBulkStartNumber,
} from "@/lib/hall.service";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { resolveOpsOutlet } from "@/lib/outlet-helpers";
import { requestOrganizationId } from "@/lib/request-organization";
import { describeTableRouteError } from "@/lib/pos-table-route-error";
import { enterFnbStaff, fnbNestSession, runWithFnbTenant, sendJson, sendRouteError } from "../../bridge";

const bulkSchema = z.object({
  outletCode: z.string().min(1).optional(),
  count: z.number().int().min(1).max(200),
  startNumber: z.number().int().positive().optional(),
  seats: z.number().int().positive().optional(),
  hallId: z.string().nullable().optional(),
});

@Controller()
export class TablesBulkController {
  @Post("api/tables/bulk")
  @HttpCode(200)
  async postBulk(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.TABLES_MANAGE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);

        const body = bulkSchema.parse(httpReq.body);
        const organizationId = requestOrganizationId();
        const outlet = await resolveOpsOutlet(body.outletCode);
        const hallId = body.hallId ?? null;
        if (hallId) {
          const hall = await findPosHallInOutlet(hallId, outlet.id);
          if (!hall) return sendJson(httpRes, { error: "Hall not found" }, 404);
        }

        const codeRows = await listPosTableCodesForOutlet(outlet.id);
        const existingCodes = codeRows.map((r) => r.code);
        const startNumber = body.startNumber ?? suggestBulkStartNumber(existingCodes);

        const result = await bulkCreatePosTables({
          organizationId,
          outletId: outlet.id,
          count: body.count,
          startNumber,
          seats: body.seats ?? 4,
          hallId,
        });

        return sendJson(httpRes, {
          ...result,
          suggestedStart: suggestBulkStartNumber(existingCodes),
        });
      });
    } catch (err) {
      const tableErr = describeTableRouteError(err);
      if (tableErr) return sendJson(httpRes, tableErr.body, tableErr.status);
      await sendRouteError(httpRes, err);
    }
  }
}