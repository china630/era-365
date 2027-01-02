import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { requestOrganizationId } from "@/lib/request-organization";
import { isManagerOperationType } from "@/lib/manager-operation-types";
import { verifyManagerForOperation } from "@/lib/services/manager-verify-for-operation.service";
import { isManagerPinError, sendManagerPinJson } from "@/lib/manager-pin-http";
import {
  denyPinOutletAccess,
  denyPinSessionCurrentOutlet,
  enterFnbStaff,
  fnbNestSession,
  nestOutletId,
  requireOutletScopeForSession,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const bodySchema = z.object({
  operationType: z.string().min(1),
  outletId: z.string().optional(),
  login: z.string().max(80).optional(),
  pin: z.string().min(4).max(8),
  card: z.string().min(4).max(256).optional(),
});

@Controller()
export class ManagerVerifyController {
  @Post("api/manager/verify")
  @HttpCode(200)
  async verify(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const body = bodySchema.parse(httpReq.body ?? {});
        if (!isManagerOperationType(body.operationType)) {
          return sendJson(httpRes, { error: "Invalid operation type" }, 400);
        }
        const organizationId = requestOrganizationId();
        const scoped = await requireOutletScopeForSession(session!, httpReq, httpRes, sendJson);
        if (session?.pin === true && !scoped) return;
        const outletId = body.outletId?.trim() || scoped || session?.outletId?.trim() || nestOutletId(httpReq);
        if (!outletId) return sendJson(httpRes, { error: "OUTLET_REQUIRED" }, 400);
        if (await denyPinOutletAccess(session, outletId, httpRes, sendJson)) return;
        if (denyPinSessionCurrentOutlet(session, outletId, httpRes, sendJson)) return;
        try {
          const manager = await verifyManagerForOperation({
            organizationId,
            outletId,
            operationType: body.operationType,
            managerLogin: body.login,
            managerPin: body.pin,
            managerCard: body.card,
          });
          return sendJson(httpRes, {
            ok: true,
            manager: {
              staffRosterId: manager.staffRosterId,
              fullName: manager.fullName,
              login: manager.login,
            },
          });
        } catch (err) {
          if (isManagerPinError(err)) {
            return sendManagerPinJson(httpRes, sendJson, err, {
              userId: session?.sub,
              operation: body.operationType,
            });
          }
          throw err;
        }
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}