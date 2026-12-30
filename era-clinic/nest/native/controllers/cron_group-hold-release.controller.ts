import { Controller, HttpCode, HttpException, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { nestHeader, withClinicPublicHttp } from "../../bridge";
import { releaseDueGroupHolds } from "@/domain/planning/group-hold.service";
import { fetchClinicPoolOrganizationIds } from "@/lib/cron-organization-ids";
import { runCronForEachTenant } from "@era/satellite-kit";

/** Release group holds whose auto-release cutoff has passed. Idempotent. */
@Controller()
export class CronGroupHoldReleaseController {
  @Post("api/cron/group-hold-release")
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
          const released = await releaseDueGroupHolds(new Date());
          return { organizationId, released };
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
