import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { fnbNightAuditPostRequestSchema } from "@era/contracts";
import { enterRequestTenant } from "@/lib/request-organization";
import { executeNightAuditStockPost } from "@/lib/stock-write-off/stock-write-off-night-audit.service";
import { nestHeader, sendJson, sendRouteError } from "../../bridge";
import { getSecret } from "@era/satellite-kit/secrets";

@Controller()
export class InternalV1NightAuditStockPostController {
  @Post("api/internal/v1/night-audit/stock-post")
  @HttpCode(200)
  async post(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      const secret = getSecret("POS_BRIDGE_SECRET").trim();
      const header = nestHeader(httpReq, "x-pos-bridge-secret")?.trim() ?? "";
      if (!secret || header !== secret) {
        return sendJson(httpRes, { error: "Unauthorized" }, 401);
      }
      const body = fnbNightAuditPostRequestSchema.parse(httpReq.body);
      enterRequestTenant(body.organizationId);
      const result = await executeNightAuditStockPost(body);
      return sendJson(httpRes, result);
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}