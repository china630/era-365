import { Controller, HttpCode, Post, Req, HttpException } from "@nestjs/common";
import type { Request } from "express";
import { nestHeader, withClinicPublicHttp } from "../../bridge";
import { sweepClosedUnpaid } from "@/domain/ops/closed-unpaid-sweep.service";
import { fetchClinicPoolOrganizationIds } from "@/lib/cron-organization-ids";
import { runCronForEachTenant } from "@era/satellite-kit";

@Controller()
export class CronClosedUnpaidSweepController {
  @Post("api/cron/closed-unpaid-sweep")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return withClinicPublicHttp(httpReq, async () => {
      const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const dryRun = url.searchParams.get("dryRun") === "1";
      const gate = await runCronForEachTenant(
        {
          satelliteKey: "industry_clinic",
          authorization: nestHeader(httpReq, "authorization"),
          cronSecretEnv: "PLATFORM_CRON_SECRET",
          fetchPoolOrganizationIds: fetchClinicPoolOrganizationIds,
        },
        async (organizationId) => {
          const result = await sweepClosedUnpaid(new Date(), { dryRun });
          return { organizationId, ...result };
        },
      );
      if (!gate.ok) {
        if (gate.status === 401) throw new HttpException("Unauthorized", 401);
        if (gate.status === 503) {
          throw new HttpException({ error: gate.reason }, 503);
        }
        return { skipped: true, reason: gate.reason, moduleKey: gate.moduleKey };
      }
      return { byOrganization: gate.results };
    });
  }
}
