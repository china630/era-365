/** Period dashboard (spec §24.1). */
import { Controller, Get, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { resolveReportOutletForSession } from "@/lib/fnb-report-outlet-scope";
import {
  dashboardPeriodReport,
  dashboardPeriodToCsv,
  resolveDashboardRange,
} from "@/lib/dashboard-period.service";
import { isPeriodRangeValid } from "@/lib/checks-period.service";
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

const querySchema = z.object({
  preset: z.enum(["today", "yesterday", "week", "custom"]).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  outletId: z.string().min(1).optional(),
  format: z.enum(["json", "csv"]).optional(),
});

@Controller()
export class DashboardPeriodController {
  @Get("api/dashboard/period")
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
          preset: url.searchParams.get("preset") ?? undefined,
          from: url.searchParams.get("from") ?? undefined,
          to: url.searchParams.get("to") ?? undefined,
          outletId: url.searchParams.get("outletId") ?? undefined,
          format: url.searchParams.get("format") ?? undefined,
        });

        const preset = q.preset ?? "today";
        const range = await resolveDashboardRange(preset, q.from, q.to);
        if (!isPeriodRangeValid(range.fromYmd, range.toYmd)) {
          return sendJson(httpRes, { error: "INVALID_PERIOD", ...range }, 400);
        }

        const outletResolved = await resolveReportOutletForSession({
          session: session!,
          cookieOutletId: nestOutletId(httpReq),
          requestedOutletId: q.outletId,
        });
        if (!outletResolved.ok) {
          return sendJson(httpRes, { error: outletResolved.error }, outletResolved.status);
        }

        const report = await dashboardPeriodReport({
          outletId: outletResolved.outletId,
          range,
        });

        if (q.format === "csv") {
          const body = dashboardPeriodToCsv(report);
          return sendBytes(
            httpRes,
            Buffer.from(body, "utf8"),
            { "Content-Type": "text/csv; charset=utf-8" },
            200,
          );
        }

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