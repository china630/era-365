import { Controller, HttpException, HttpCode, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { enterRequestTenant } from "@/lib/request-organization";
import { listWorkforceRolesForBridge } from "@/lib/services/workforce-role-sync.service";
import { secretMatches, secretSource } from "@era/satellite-kit/secrets";
import { ensureManagedSecretsFresh } from "@era/satellite-kit/secrets/store";
/** Control plane reads role codes. Permissions stay on this satellite. */

@Controller()
export class InternalV1WorkforceRolesController {
  @Get("api/internal/v1/workforce/roles")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
  await ensureManagedSecretsFresh();
  const header = nestHeader(httpReq, "x-satellite-bridge-secret")?.trim() ?? "";
  if (secretSource("SATELLITE_BRIDGE_SECRET") === "missing" || !secretMatches("SATELLITE_BRIDGE_SECRET", header)) {
    throw new HttpException({ error: "Unauthorized" }, 401);
  }
  const organizationId =
    requestUrl.searchParams.get("organizationId")?.trim() ?? "";
  if (!organizationId) {
    throw new HttpException({ error: "organizationId required" }, 400);
  }
  enterRequestTenant(organizationId);
  const roles = await listWorkforceRolesForBridge(organizationId);
  return {
    roles: roles.map((role) => ({
      code: role.code,
      name: role.name,
      active: true,
    })),
  };
    });
  }
}
