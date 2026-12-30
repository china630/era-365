import { Controller, Get, HttpCode, Req, HttpException } from "@nestjs/common";
import type { Request } from "express";
import {
  nestHeader,
  withClinicPublicHttp,
} from "../../bridge";
import { enterRequestTenant } from "@/lib/request-organization";
import { listWorkforceOrgRoles } from "@/domain/auth/clinic-rbac.service";
import { satelliteBridgeHeaderOk, secretSource, getSecret } from "@era/satellite-kit/secrets";
import { ensureManagedSecretsFresh } from "@era/satellite-kit/secrets/store";

/** Control plane reads role codes. Permissions stay on this satellite. */

@Controller()
export class InternalV1WorkforceRolesController {

  @Get("api/internal/v1/workforce/roles")
  @HttpCode(200)
  async get_0(
    @Req() httpReq: Request,
  ) {
    return withClinicPublicHttp(httpReq, async () => {
      await ensureManagedSecretsFresh();
      const header = nestHeader(httpReq, "x-satellite-bridge-secret")?.trim() ?? "";
      const clinicAlias = getSecret("CLINIC_BRIDGE_SECRET").trim();
      if (secretSource("SATELLITE_BRIDGE_SECRET") === "missing" && !clinicAlias) {
        throw new HttpException({ error: "Unauthorized" }, 401);
      }
      if (!satelliteBridgeHeaderOk(header)) {
        throw new HttpException({ error: "Unauthorized" }, 401);
      }
  const organizationId =
    new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").searchParams.get("organizationId")?.trim() ?? "";
  if (!organizationId) {
    throw new HttpException({ error: "organizationId required" }, 400);
  }
  enterRequestTenant(organizationId);
  const roles = await listWorkforceOrgRoles(organizationId);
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
