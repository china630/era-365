/** Period check list (spec §12.3). */
import { Controller, Get, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { currentBusinessDayKey } from "@/lib/business-day";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { resolveReportOutletForSession } from "@/lib/fnb-report-outlet-scope";
import {
  checksPeriodAllRowsForExport,
  checksPeriodReport,
  checksPeriodToCsv,
  isPeriodRangeValid,
  type ChecksPeriodTab,
} from "@/lib/checks-period.service";
import {
  enterFnbStaff,
  fnbNestSession,
  nestOutletId,
  requireOutletScopeForSession,
  runWithFnbTenant,
  sendBytes,
  sendJson,
  sendRouteError,
} from "../../bridge";

const tabSchema = z.enum(["all", "open", "closed", "discounted", "refund", "cancelled"]);

const querySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  outletId: z.string().min(1).optional(),
  tab: tabSchema.optional(),
  page: z.coerce.number().int().min(1).optional(),
  table: z.string().max(64).optional(),
  waiter: z.string().max(120).optional(),
  checkNo: z.coerce.number().int().positive().optional(),
  method: z.string().max(32).optional(),
  format: z.enum(["json", "csv"]).optional(),
});

@Controller()
export class ChecksPeriodController {
  @Get("api/checks/period")
  @HttpCode(200)
  async getPeriod(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.SCREEN_SALES);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;

        const url = new URL(
          new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString(),
        );
        const q = querySchema.parse({
          from: url.searchParams.get("from") ?? undefined,
          to: url.searchParams.get("to") ?? undefined,
          outletId: url.searchParams.get("outletId") ?? undefined,
          tab: url.searchParams.get("tab") ?? undefined,
          page: url.searchParams.get("page") ?? undefined,
          table: url.searchParams.get("table") ?? undefined,
          waiter: url.searchParams.get("waiter") ?? undefined,
          checkNo: url.searchParams.get("checkNo") ?? undefined,
          method: url.searchParams.get("method") ?? undefined,
          format: url.searchParams.get("format") ?? undefined,
        });

        const profile = await getFnbOrgProfile();
        const today = currentBusinessDayKey(new Date(), profile.businessDayStart);
        const fromYmd = q.from ?? today;
        const toYmd = q.to ?? today;
        if (!isPeriodRangeValid(fromYmd, toYmd)) {
          return sendJson(httpRes, { error: "INVALID_PERIOD", fromYmd, toYmd }, 400);
        }

        const outletResolved = await resolveReportOutletForSession({
          session: session!,
          cookieOutletId: nestOutletId(httpReq),
          requestedOutletId: q.outletId,
        });
        if (!outletResolved.ok) {
          return sendJson(httpRes, { error: outletResolved.error }, outletResolved.status);
        }

        const tab = (q.tab ?? "all") as ChecksPeriodTab;
        const filters = {
          outletId: outletResolved.outletId,
          fromYmd,
          toYmd,
          tab,
          page: q.page ?? 1,
          tableCode: q.table,
          waiterLabel: q.waiter,
          dayNo: q.checkNo,
          paymentMethod: q.method,
        };

        if (q.format === "csv") {
          const rows = await checksPeriodAllRowsForExport(filters);
          const body = checksPeriodToCsv(rows);
          return sendBytes(
            httpRes,
            Buffer.from(body, "utf8"),
            { "Content-Type": "text/csv; charset=utf-8" },
            200,
          );
        }

        const report = await checksPeriodReport(filters);
        return sendJson(httpRes, {
          ...report,
          canPickOutlet: outletResolved.canPickOutlet,
          outletId: outletResolved.outletId,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}