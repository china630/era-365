/** Idempotent backfill of control-plane F&B outlets into ops DB. */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { assertEnvServiceToken } from "@era/satellite-kit";
import { syncCommercialOutletsBatch } from "@/lib/commercial-outlet-materialize";
import {
  assertS2SOrganizationIdHeader,
  runInS2SRequestTenant,
} from "@/lib/request-organization";
import { nestHeader, sendJson, sendRouteError } from "../../bridge";

const bodySchema = z.object({
  organizationId: z.string().min(1),
  outlets: z
    .array(
      z.object({
        code: z.string().min(1),
        name: z.string().min(1),
        status: z.enum(["ACTIVE", "SUSPENDED"]).default("ACTIVE"),
      }),
    )
    .min(1),
});

@Controller()
export class InternalV1CommercialOutletsSyncController {
  @Post("api/internal/v1/commercial-outlets/sync")
  @HttpCode(200)
  async post(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      const authz = assertEnvServiceToken({
        expectedEnvKeys: ["SATELLITE_EVENT_SERVICE_TOKEN", "CONTROL_PLANE_SERVICE_TOKEN"],
        authorization: nestHeader(httpReq, "authorization"),
        xServiceToken: nestHeader(httpReq, "x-service-token"),
        allowOpenInNonProduction: false,
      });
      if (!authz.ok) {
        return sendJson(httpRes, { error: authz.error }, authz.status);
      }

      const body = bodySchema.parse(httpReq.body);
      assertS2SOrganizationIdHeader(
        body.organizationId,
        nestHeader(httpReq, "x-era-organization-id"),
      );

      const result = await runInS2SRequestTenant(body.organizationId, async () =>
        syncCommercialOutletsBatch(body.organizationId, body.outlets),
      );
      return sendJson(httpRes, result);
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}