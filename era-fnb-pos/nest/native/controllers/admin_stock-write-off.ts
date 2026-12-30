import { Controller, Get, HttpCode, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import {
  fetchStockWriteOffPolicy,
  putStockWriteOffPolicy,
  SATELLITE_STOCK_WRITE_OFF_KEYS,
} from "@era/satellite-kit";
import { stockWriteOffTimingModeSchema } from "@era/contracts";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { getFnbSetting, setFnbSetting } from "@/lib/fnb-settings";
import { resolveFnbStockWriteOffTiming } from "@/lib/stock-write-off/stock-write-off-timing.service";
import {
  listPendingSkuMapping,
  remapStockWriteOffSku,
  retryStockWriteOffRecords,
} from "@/lib/stock-write-off/stock-write-off-queue.service";
import { enterFnbStaff, fnbNestSession, runWithFnbTenant, sendJson, sendRouteError } from "../../bridge";

@Controller()
export class AdminStockWriteOffController {
  @Get("api/admin/stock-write-off")
  @HttpCode(200)
  async get(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.ADMIN_INTEGRATION);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        if (!session?.organizationId) return sendJson(httpRes, { error: "Unauthorized" }, 401);
        const org = session.organizationId;
        const policy = await fetchStockWriteOffPolicy(org, SATELLITE_STOCK_WRITE_OFF_KEYS.FNB);
        const effective = await resolveFnbStockWriteOffTiming(org);
        const externalWarehouseUrl = await getFnbSetting("stock.externalWarehouseUrl", { org });
        const needsMapping = await listPendingSkuMapping(org);
        return sendJson(httpRes, {
          policy,
          effectiveTiming: effective,
          externalWarehouseUrl,
          needsMapping,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Patch("api/admin/stock-write-off")
  @HttpCode(200)
  async patch(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.ADMIN_INTEGRATION);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        if (!session?.organizationId) return sendJson(httpRes, { error: "Unauthorized" }, 401);
        const body = z
          .object({
            timingMode: stockWriteOffTimingModeSchema.optional(),
            externalWarehouseUrl: z.string().max(512).optional(),
            stockConsumptionEnabled: z.boolean().optional(),
          })
          .parse(httpReq.body);
        const org = session.organizationId;
        if (body.timingMode) {
          await putStockWriteOffPolicy({
            organizationId: org,
            satelliteKey: SATELLITE_STOCK_WRITE_OFF_KEYS.FNB,
            timingMode: body.timingMode,
            actorUserId: session.sub ?? null,
          });
        }
        if (body.externalWarehouseUrl !== undefined) {
          await setFnbSetting(
            "stock.externalWarehouseUrl",
            body.externalWarehouseUrl.trim(),
            { org },
            session.sub ?? null,
          );
        }
        if (typeof body.stockConsumptionEnabled === "boolean") {
          await setFnbSetting(
            "stock.consumptionEnabled",
            body.stockConsumptionEnabled,
            { org },
            session.sub ?? null,
          );
        }
        return sendJson(httpRes, { ok: true });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/admin/stock-write-off/remap-sku")
  @HttpCode(200)
  async remap(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.ADMIN_INTEGRATION);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        if (!session?.organizationId) return sendJson(httpRes, { error: "Unauthorized" }, 401);
        const body = z.object({ recordId: z.string().min(1), sku: z.string().min(1) }).parse(httpReq.body);
        await remapStockWriteOffSku(session.organizationId, body.recordId, body.sku);
        await retryStockWriteOffRecords(session.organizationId, [body.recordId]);
        return sendJson(httpRes, { ok: true });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}