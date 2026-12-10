/** Release unused promo allotment rooms before arrival. Idempotent. */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { releaseDuePromoAllotments } from "@/lib/services/infotour-promo.service";
import { fetchHotelPoolOrganizationIds } from "@/lib/cron-organization-ids";
import { runCronForEachTenant } from "@era/satellite-kit";
import { nestHeader, runWithStaffTenantIfPresent, sendJson, sendRouteError } from "../../bridge";

@Controller()
export class CronInfotourAutoReleaseController {
  @Post("api/cron/infotour-auto-release")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      await runWithStaffTenantIfPresent(httpReq, async () => {
        const gate = await runCronForEachTenant(
          {
            satelliteKey: "industry_hotel_pms",
            moduleKey: "hotel_distribution",
            authorization: nestHeader(httpReq, "authorization"),
            cronSecretEnv: "HOTEL_CRON_SECRET",
            fetchPoolOrganizationIds: fetchHotelPoolOrganizationIds,
          },
          async (organizationId) => {
            const result = await releaseDuePromoAllotments(new Date());
            return { organizationId, ...result };
          },
        );
        if (!gate.ok) {
          if (gate.status === 401) {
            httpRes.status(401).send("Unauthorized");
            return;
          }
          if (gate.status === 503) {
            return sendJson(httpRes, { error: gate.reason }, 503);
          }
          return sendJson(httpRes, { skipped: true, reason: gate.reason, moduleKey: gate.moduleKey });
        }
        return sendJson(httpRes, { byOrganization: gate.results });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
