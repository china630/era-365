/** Lifted from era-hotel-pms/nest/generated/internal_v1_workforce_roles.ts. Domain body unchanged. */
import { Controller, Get, Post, Put, Patch, Delete, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { enterRequestTenant } from "@/lib/request-organization";
import { listWorkforceRolesForBridge } from "@/lib/services/workforce-role-sync.service";
import { enterHotelStaff, hotelNestSession, nestHeader, nestQuery, readNestForm, rejectMissingAgency, runWithHotelTenant, runWithStaffTenantIfPresent, sendBytes, sendJson, sendRouteError } from "../../bridge";
import { secretMatches, secretSource } from "@era/satellite-kit/secrets";
import { ensureManagedSecretsFresh } from "@era/satellite-kit/secrets/store";

/** Control plane reads role codes. Permissions stay on this satellite. */


@Controller()
export class InternalV1WorkforceRolesController {
  @Get("api/internal/v1/workforce/roles")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    try {
      const web = await (async () => {
        return runWithStaffTenantIfPresent(httpReq, async () => {

  await ensureManagedSecretsFresh();
  const header = nestHeader(httpReq, "x-satellite-bridge-secret")?.trim() ?? "";
  if (secretSource("SATELLITE_BRIDGE_SECRET") === "missing" || !secretMatches("SATELLITE_BRIDGE_SECRET", header)) {
    return sendJson(httpRes, { error: "Unauthorized" }, 401);
  }
  const organizationId =
    requestUrl.searchParams.get("organizationId")?.trim() ?? "";
  if (!organizationId) {
    return sendJson(httpRes, { error: "organizationId required" }, 400);
  }
  enterRequestTenant(organizationId);
  const roles = await listWorkforceRolesForBridge(organizationId);
  return sendJson(httpRes, {
    roles: roles.map((role) => ({
      code: role.code,
      name: role.name,
      active: true,
    })),
  });

        });
      })();
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
    }
}
