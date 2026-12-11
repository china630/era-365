import { Controller, HttpException, HttpCode, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { enterRequestTenant } from "@/lib/request-organization";
import { listActiveRevenueCodeSummaries } from "@/lib/services/master-data.service";
import { assertEnvServiceToken } from "@era/satellite-kit";
/**
 * Active hotel revenue codes for department satellites.
 * Bearer SATELLITE_EVENT_SERVICE_TOKEN. organizationId selects the tenant.
 */

@Controller()
export class InternalV1RevenueCodesController {
  @Get("api/internal/v1/revenue-codes")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
  try {
    const gate = assertEnvServiceToken({
      expectedEnvKeys: ["SATELLITE_EVENT_SERVICE_TOKEN"],
      authorization: nestHeader(httpReq, "authorization"),
      xServiceToken: nestHeader(httpReq, "x-service-token"),
    });
    if (!gate.ok) throw new HttpException({ error: gate.error }, 401);

    const url = requestUrl;
    const organizationId = url.searchParams.get("organizationId")?.trim() ?? "";
    if (!organizationId) {
      throw new HttpException({ error: "organizationId required" }, 400);
    }
    enterRequestTenant(organizationId);
    const codes = await listActiveRevenueCodeSummaries();
    return { codes };
  } catch (err) {
    if (err instanceof HttpException) throw err;
    const message = err instanceof Error ? err.message : "Revenue codes failed";
    throw new HttpException({ error: message }, 500);
  }
    });
  }
}
