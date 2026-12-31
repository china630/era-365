import type { Express, Request as ExpressRequest, Response as ExpressResponse } from "express";
import { z } from "zod";
import { stockWriteOffTimingModeSchema, SATELLITE_STOCK_WRITE_OFF_KEYS } from "@era/contracts";
import { fetchStockWriteOffPolicy, putStockWriteOffPolicy } from "@era/satellite-kit";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { resolveWholesaleStockWriteOffTiming } from "@/lib/stock-write-off/stock-write-off-timing.service";
import {
  enterWholesaleStaff,
  runWithWholesaleTenant,
  sendJson,
  sendRouteError,
  wholesaleNestSession,
} from "./bridge";

const patchSchema = z.object({ timingMode: stockWriteOffTimingModeSchema });

export function registerWholesaleStockWriteOffAdmin(http: Express): void {
  http.get("/api/admin/stock-write-off", async (httpReq: ExpressRequest, httpRes: ExpressResponse) => {
    if (!(await enterWholesaleStaff(httpReq, httpRes))) return;
    try {
      const session = await wholesaleNestSession(httpReq);
      await runWithWholesaleTenant(session, async () => {
        assertPermission(session, PERMISSIONS.SCREEN_ADMIN_SETTINGS);
        const org = session.organizationId?.trim();
        if (!org) return sendJson(httpRes, { error: "Unauthorized" }, 401);
        const resolved = await resolveWholesaleStockWriteOffTiming(org);
        const policy = await fetchStockWriteOffPolicy(org, SATELLITE_STOCK_WRITE_OFF_KEYS.WHOLESALE);
        sendJson(httpRes, {
          effectiveTiming: resolved.effective,
          policy,
          hasOrchestratorPolicy: resolved.hasOrchestratorPolicy,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });

  http.patch("/api/admin/stock-write-off", async (httpReq: ExpressRequest, httpRes: ExpressResponse) => {
    if (!(await enterWholesaleStaff(httpReq, httpRes))) return;
    try {
      const session = await wholesaleNestSession(httpReq);
      await runWithWholesaleTenant(session, async () => {
        assertPermission(session, PERMISSIONS.SCREEN_ADMIN_SETTINGS);
        const org = session.organizationId?.trim();
        if (!org) return sendJson(httpRes, { error: "Unauthorized" }, 401);
        const body = patchSchema.parse(httpReq.body ?? {});
        const policy = await putStockWriteOffPolicy({
          organizationId: org,
          satelliteKey: SATELLITE_STOCK_WRITE_OFF_KEYS.WHOLESALE,
          timingMode: body.timingMode,
          actorUserId: session.sub ?? null,
        });
        const resolved = await resolveWholesaleStockWriteOffTiming(org);
        sendJson(httpRes, {
          effectiveTiming: resolved.effective,
          policy,
          hasOrchestratorPolicy: resolved.hasOrchestratorPolicy,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}