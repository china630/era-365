/** Move a line to another open ticket (F3 stub). */
import { Controller, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import { moveTicketLineToTicket } from "@/lib/services/ticket-merge.service";
import { enqueueKitchenMoveChit } from "@/lib/kitchen-aux-print.service";
import { prisma } from "@/lib/prisma";
import { recordFbAudit } from "@/lib/satellite-audit";
import {
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const bodySchema = z.object({
  targetTicketId: z.string().min(1),
});

@Controller()
export class TicketsIdLinesLineIdMoveController {
  @Post("api/tickets/:id/lines/:lineId/move")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.TICKETS_LINES);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const sourceTicketId = httpReq.params.id;
        const lineId = httpReq.params.lineId;
        const body = bodySchema.parse(httpReq.body ?? {});
        try {
          const line = await prisma.ticketLine.findFirst({
            where: { id: lineId, ticketId: sourceTicketId, organizationId },
            select: { kitchenStatus: true },
          });
          const result = await moveTicketLineToTicket(
            organizationId,
            sourceTicketId,
            lineId,
            body.targetTicketId,
          );
          if (line && line.kitchenStatus !== "NEW" && line.kitchenStatus !== "VOID") {
            await enqueueKitchenMoveChit({
              organizationId,
              ticketId: body.targetTicketId,
              lineIds: [lineId],
            });
          }
          await recordFbAudit(
            {
              userId: session?.sub,
              request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
            },
            "TicketLine",
            lineId,
            "MOVE_LINE",
            result,
          );
          return sendJson(httpRes, result);
        } catch (err) {
          const message = err instanceof Error ? err.message : "Move failed";
          return sendJson(httpRes, { error: message }, 400);
        }
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}