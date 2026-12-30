/** Hotel night audit — open F&B checks gate (spec §28.4). */
import { Controller, Get, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { enterRequestTenant } from "@/lib/request-organization";
import { listOpenTicketsForHotelNightAudit } from "@/lib/stock-write-off/stock-write-off-night-audit.service";
import { nestHeader, sendJson, sendRouteError } from "../../bridge";
import { getSecret } from "@era/satellite-kit/secrets";

function organizationIdFrom(req: Request): string {
  return (
    nestHeader(req, "x-era-organization-id")?.trim() ||
    new URL(req.originalUrl ?? req.url ?? "/", "http://127.0.0.1").searchParams
      .get("organizationId")
      ?.trim() ||
    ""
  );
}

@Controller()
export class InternalV1NightAuditOpenTicketsController {
  @Get("api/internal/v1/night-audit/open-tickets")
  @HttpCode(200)
  async get(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      const secret = getSecret("POS_BRIDGE_SECRET").trim();
      const header = nestHeader(httpReq, "x-pos-bridge-secret")?.trim() ?? "";
      if (!secret || header !== secret) {
        return sendJson(httpRes, { error: "Unauthorized" }, 401);
      }
      const organizationId = organizationIdFrom(httpReq);
      if (!organizationId) {
        return sendJson(httpRes, { error: "organizationId required" }, 400);
      }
      enterRequestTenant(organizationId);
      const open = await listOpenTicketsForHotelNightAudit(organizationId);
      return sendJson(httpRes, { open });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}