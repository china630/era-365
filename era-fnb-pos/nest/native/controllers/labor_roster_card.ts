import { Controller, Delete, HttpCode, Param, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { bindAccessCardToStaff, revokeAccessCardFromStaff } from "@/lib/access-card/service";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { ROSTER_WRITE } from "@/lib/auth/read-permission-sets";
import { requestOrganizationId } from "@/lib/request-organization";
import { enterFnbStaff, fnbNestSession, runWithFnbTenant, sendJson, sendRouteError } from "../../bridge";

const bodySchema = z.object({
  card: z.string().min(4).max(256),
});

@Controller()
export class LaborRosterCardController {
  @Post("api/labor/roster/:id/access-card")
  @HttpCode(200)
  async bind(
    @Param("id") id: string,
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, ROSTER_WRITE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const body = bodySchema.parse(httpReq.body);
        const result = await bindAccessCardToStaff({
          organizationId: requestOrganizationId(),
          staffId: id,
          payload: body.card,
          actorUserId: session?.sub ?? null,
          request: { headers: { get: (name) => httpReq.headers[name.toLowerCase()] as string | null } },
        });
        if (!result.ok) return sendJson(httpRes, { error: result.error }, result.status);
        return sendJson(httpRes, {
          hasAccessCard: result.hasAccessCard,
          accessCardLast4: result.accessCardLast4,
          rebound: result.rebound,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }

  @Delete("api/labor/roster/:id/access-card")
  @HttpCode(200)
  async revoke(
    @Param("id") id: string,
    @Req() httpReq: Request,
    @Res({ passthrough: false }) httpRes: Response,
  ) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessAnyPermission(session, ROSTER_WRITE);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const result = await revokeAccessCardFromStaff({
          organizationId: requestOrganizationId(),
          staffId: id,
          actorUserId: session?.sub ?? null,
          request: { headers: { get: (name) => httpReq.headers[name.toLowerCase()] as string | null } },
        });
        if (!result.ok) return sendJson(httpRes, { error: result.error }, result.status);
        return sendJson(httpRes, { hasAccessCard: false, accessCardLast4: null });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
