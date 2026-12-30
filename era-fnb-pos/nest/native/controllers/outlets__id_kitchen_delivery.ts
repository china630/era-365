import { Controller, Get, Patch, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import { recordFbAudit } from "@/lib/satellite-audit";
import {
  inferDefaultKitchenDeliveryMode,
  orgHasKitchenModule,
  outletHasKitchenPrinter,
} from "@/lib/kitchen-delivery-mode";
import {
  enterFnbStaff,
  fnbNestSession,
  nestOutletId,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const patchSchema = z.object({
  kitchenDeliveryMode: z.enum(["SCREEN", "PRINT", "BOTH"]),
});

@Controller()
export class OutletsIdKitchenDeliveryController {
  @Get("api/outlets/:id/kitchen-delivery")
  @HttpCode(200)
  async get(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_ADMIN_SETTINGS,
          PERMISSIONS.OUTLETS_MANAGE,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const outlet = await prisma.outlet.findFirst({
          where: { id: httpReq.params.id, organizationId },
        });
        if (!outlet) return sendJson(httpRes, { error: "Not found" }, 404);
        const [hasPrinter, hasKds] = await Promise.all([
          outletHasKitchenPrinter(outlet.id),
          orgHasKitchenModule(organizationId),
        ]);
        return sendJson(httpRes, {
          outletId: outlet.id,
          kitchenDeliveryMode: outlet.kitchenDeliveryMode,
          hasKitchenPrinter: hasPrinter,
          hasKitchenModule: hasKds,
          suggestedDefault: await inferDefaultKitchenDeliveryMode({
            organizationId,
            outletId: outlet.id,
            capTill: outlet.capTill,
          }),
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Patch("api/outlets/:id/kitchen-delivery")
  @HttpCode(200)
  async patch(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, [
          PERMISSIONS.SCREEN_ADMIN_SETTINGS,
          PERMISSIONS.OUTLETS_MANAGE,
        ]);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const body = patchSchema.parse(httpReq.body ?? {});
        const organizationId = requestOrganizationId();
        const outlet = await prisma.outlet.findFirst({
          where: { id: httpReq.params.id, organizationId },
        });
        if (!outlet) return sendJson(httpRes, { error: "Not found" }, 404);
        const sessionOutletId = session?.outletId?.trim() || nestOutletId(httpReq);
        const perms = new Set(session?.permissions ?? []);
        const crossOutletOk =
          perms.has(PERMISSIONS.SCREEN_ADMIN_SETTINGS) || perms.has(PERMISSIONS.OUTLETS_MANAGE);
        if (sessionOutletId && sessionOutletId !== outlet.id && !crossOutletOk) {
          return sendJson(httpRes, { error: "Outlet mismatch", code: "OUTLET_MISMATCH" }, 403);
        }
        const [hasPrinter, hasKds] = await Promise.all([
          outletHasKitchenPrinter(outlet.id),
          orgHasKitchenModule(organizationId),
        ]);
        if (body.kitchenDeliveryMode === "PRINT" && !hasPrinter) {
          return sendJson(httpRes, { error: "Kitchen printer required" }, 400);
        }
        if (
          (body.kitchenDeliveryMode === "SCREEN" || body.kitchenDeliveryMode === "BOTH") &&
          !hasKds
        ) {
          return sendJson(httpRes, { error: "Kitchen module inactive for screen mode" }, 400);
        }
        const updated = await prisma.outlet.update({
          where: { id: outlet.id },
          data: { kitchenDeliveryMode: body.kitchenDeliveryMode },
        });
        await recordFbAudit(
          { userId: session?.sub },
          "Outlet",
          outlet.id,
          "KITCHEN_DELIVERY_MODE",
          { from: outlet.kitchenDeliveryMode, to: body.kitchenDeliveryMode },
        );
        return sendJson(httpRes, {
          outletId: updated.id,
          kitchenDeliveryMode: updated.kitchenDeliveryMode,
          hasKitchenPrinter: hasPrinter,
          hasKitchenModule: hasKds,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}