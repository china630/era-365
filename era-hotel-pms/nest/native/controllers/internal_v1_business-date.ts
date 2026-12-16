import { Controller, HttpException, HttpCode, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { enterRequestTenant } from "@/lib/request-organization";
import { assertEnvServiceToken } from "@era/satellite-kit";
import { getCurrentBusinessDate } from "@/lib/services/business-date.service";

/** Open hotel business day for department-clinic consumables. Bearer SATELLITE_EVENT_SERVICE_TOKEN. */

@Controller()
export class InternalV1BusinessDateController {
  @Get("api/internal/v1/business-date")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {
      try {
        const gate = assertEnvServiceToken({
          expectedEnvKeys: ["SATELLITE_EVENT_SERVICE_TOKEN"],
          authorization: nestHeader(httpReq, "authorization"),
          xServiceToken: nestHeader(httpReq, "x-service-token"),
        });
        if (!gate.ok) throw new HttpException({ error: gate.error }, 401);
        const organizationId = String(httpReq.query.organizationId ?? "").trim();
        if (!organizationId) throw new HttpException({ error: "organizationId required" }, 400);
        enterRequestTenant(organizationId);
        const current = await getCurrentBusinessDate();
        return { businessDate: current.toISOString().slice(0, 10) };
      } catch (err) {
        if (err instanceof HttpException) throw err;
        const message = err instanceof Error ? err.message : "Business date failed";
        throw new HttpException({ error: message }, 400);
      }
    });
  }
}
