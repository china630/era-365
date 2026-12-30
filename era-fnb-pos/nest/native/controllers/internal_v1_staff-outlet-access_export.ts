import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { assertEnvServiceToken } from "@era/satellite-kit";
import { exportStaffOutletAccessForBackfill } from "@/lib/staff-outlet-access.service";
import { enterRequestTenant } from "@/lib/request-organization";
import {
  nestHeader,
  runWithStaffTenantIfPresent,
  sendJson,
  sendRouteError,
} from "../../bridge";

const bodySchema = z.object({
  organizationId: z.string().min(1),
});

@Controller()
export class InternalV1StaffOutletAccessExportController {
  @Post("api/internal/v1/staff-outlet-access/export")
  @HttpCode(200)
  async post(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      await runWithStaffTenantIfPresent(httpReq, async () => {
        const authz = assertEnvServiceToken({
          expectedEnvKeys: [
            "SATELLITE_EVENT_SERVICE_TOKEN",
            "CONTROL_PLANE_SERVICE_TOKEN",
          ],
          authorization: nestHeader(httpReq, "authorization"),
          xServiceToken: nestHeader(httpReq, "x-service-token"),
          allowOpenInNonProduction: false,
        });
        if (!authz.ok) {
          return sendJson(httpRes, { error: authz.error }, authz.status);
        }
        const body = bodySchema.parse(httpReq.body);
        enterRequestTenant(body.organizationId);
        const payload = await exportStaffOutletAccessForBackfill(body.organizationId);
        return sendJson(httpRes, payload);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}