import { Controller, Get, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { kdsOutletIsScreenOnly } from "@/lib/kds.service";
import { resolveOutletKitchenDeliveryMode } from "@/lib/kitchen-delivery-mode";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import {
  enterFnbStaff,
  fnbNestSession,
  nestOutletId,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

@Controller()
export class KdsContextController {
  @Get("api/kds/context")
  @HttpCode(200)
  async get(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.KDS_BUMP,
          PERMISSIONS.SCREEN_WAITER_KITCHEN,
          PERMISSIONS.SCREEN_SALES,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const outletId = session?.outletId?.trim() || nestOutletId(httpReq);
        if (!outletId) return sendJson(httpRes, { error: "Outlet required" }, 400);
        const outlet = await prisma.outlet.findFirst({
          where: { id: outletId, organizationId },
        });
        if (!outlet) return sendJson(httpRes, { error: "Outlet not found" }, 404);
        const deliveryMode = await resolveOutletKitchenDeliveryMode({
          organizationId,
          outletId: outlet.id,
          capTill: outlet.capTill,
          stored: outlet.kitchenDeliveryMode,
        });
        const printOnlyOutlet = await kdsOutletIsScreenOnly(outlet.id);
        return sendJson(httpRes, {
          outletId: outlet.id,
          outletCode: outlet.code,
          deliveryMode,
          printOnlyOutlet,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}