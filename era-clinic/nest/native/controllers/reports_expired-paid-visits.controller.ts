import { Controller, Get, HttpCode, Req, UseGuards } from "@nestjs/common";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import type { Request } from "express";
import { withClinicStaff, clinicBody } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { listExpiredPaidVisits } from "@/domain/visit/paid-visit-entitlement.service";

@Controller()
export class ReportsExpiredPaidVisitsController {
  @UseGuards(ClinicApiGuard)
  @Get("api/reports/expired-paid-visits")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(
        session,
        CLINIC_PERMISSION.SCREEN_ADMIN_SETTINGS,
      );
      if (denied) return clinicBody(denied);
      const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const items = await listExpiredPaidVisits({
        from: url.searchParams.get("from") ?? undefined,
        to: url.searchParams.get("to") ?? undefined,
        q: url.searchParams.get("q") ?? undefined,
      });
      return { items };
    });
  }
}
