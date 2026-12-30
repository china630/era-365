/** CP → F&B projection for staff outlet assignments. */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { assertEnvServiceToken } from "@era/satellite-kit";
import {
  applyStaffOutletAccessSync,
  StaffOutletAccessStaleSyncError,
} from "@/lib/staff-outlet-access.service";
import { enterRequestTenant } from "@/lib/request-organization";
import {
  nestHeader,
  runWithStaffTenantIfPresent,
  sendJson,
  sendRouteError,
} from "../../bridge";

const bodySchema = z.object({
  organizationId: z.string().min(1),
  revision: z.number().int().nonnegative(),
  assignments: z
    .array(
      z.object({
        cpEmploymentId: z.string().min(1),
        outletCode: z.string().min(1),
        isPrimary: z.boolean(),
      }),
    )
    .default([]),
  registryOpsCodes: z.array(z.string()).optional(),
});

@Controller()
export class InternalV1StaffOutletAccessSyncController {
  @Post("api/internal/v1/staff-outlet-access/sync")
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
        try {
          const result = await applyStaffOutletAccessSync(body);
          return sendJson(httpRes, result);
        } catch (err) {
          if (err instanceof StaffOutletAccessStaleSyncError) {
            return sendJson(httpRes, { error: err.code }, 409);
          }
          throw err;
        }
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}