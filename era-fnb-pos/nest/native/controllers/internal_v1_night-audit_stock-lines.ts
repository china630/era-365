import { Controller, Get, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { enterRequestTenant } from "@/lib/request-organization";
import { collectNightAuditStockLines } from "@/lib/stock-write-off/stock-write-off-night-audit.service";
import { nestHeader, sendJson, sendRouteError } from "../../bridge";
import { getSecret } from "@era/satellite-kit/secrets";

@Controller()
export class InternalV1NightAuditStockLinesController {
  @Get("api/internal/v1/night-audit/stock-lines")
  @HttpCode(200)
  async get(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      const secret = getSecret("POS_BRIDGE_SECRET").trim();
      const header = nestHeader(httpReq, "x-pos-bridge-secret")?.trim() ?? "";
      if (!secret || header !== secret) {
        return sendJson(httpRes, { error: "Unauthorized" }, 401);
      }
      const q = z
        .object({
          organizationId: z.string().min(1),
          businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        })
        .parse({
          organizationId:
            nestHeader(httpReq, "x-era-organization-id")?.trim() ||
            new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").searchParams.get(
              "organizationId",
            ),
          businessDate: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1")
            .searchParams.get("businessDate"),
        });
      enterRequestTenant(q.organizationId);
      const lines = await collectNightAuditStockLines(q.organizationId, q.businessDate);
      return sendJson(httpRes, { lines });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}