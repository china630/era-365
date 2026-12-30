import { Controller, HttpCode, Post, Req, HttpException } from "@nestjs/common";
import type { Request } from "express";
import { nestHeader, withClinicPublicHttp } from "../../bridge";
import { flushConsumptionOutbox } from "@/domain/procedure/procedure-consumption-outbox";
import { fetchClinicPoolOrganizationIds } from "@/lib/cron-organization-ids";
import { runCronForEachTenant } from "@era/satellite-kit";

@Controller()
export class CronConsumptionOutboxFlushController {
  @Post("api/cron/consumption-outbox-flush")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return withClinicPublicHttp(httpReq, async () => {
      const gate = await runCronForEachTenant(
        {
          satelliteKey: "industry_clinic",
          authorization: nestHeader(httpReq, "authorization"),
          cronSecretEnv: "PLATFORM_CRON_SECRET",
          fetchPoolOrganizationIds: fetchClinicPoolOrganizationIds,
        },
        async (organizationId) => {
          await flushConsumptionOutbox();
          return { organizationId, flushed: true };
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
