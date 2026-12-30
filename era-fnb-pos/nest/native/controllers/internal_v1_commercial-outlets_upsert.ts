/** CP → F&B commercial outlet materialize (service token). */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { assertEnvServiceToken } from "@era/satellite-kit";
import { upsertCommercialOutletInFnb } from "@/lib/commercial-outlet-materialize";
import {
  assertS2SOrganizationIdHeader,
  runInS2SRequestTenant,
} from "@/lib/request-organization";
import { nestHeader, sendJson, sendRouteError } from "../../bridge";

const bodySchema = z.object({
  organizationId: z.string().min(1),
  code: z.string().min(1),
  name: z.string().min(1),
  status: z.enum(["ACTIVE", "SUSPENDED"]).default("ACTIVE"),
});

@Controller()
export class InternalV1CommercialOutletsUpsertController {
  @Post("api/internal/v1/commercial-outlets/upsert")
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

      const outlet = await runInS2SRequestTenant(body.organizationId, async () =>
        upsertCommercialOutletInFnb(body),
      );
      return sendJson(httpRes, {
        id: outlet.id,
        code: outlet.code,
        name: outlet.name,
        active: outlet.active,
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}