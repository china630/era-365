import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import { sessionActorName } from "@/lib/session";
import { moveTicketLinesBatch } from "@/lib/services/ticket-merge.service";
import { recordFbAudit } from "@/lib/satellite-audit";
import {
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const batchMoveSchema = z
  .object({
    lineIds: z.array(z.string().min(1)).min(1).max(64),
    targetTicketId: z.string().min(1).optional(),
    targetTableId: z.string().min(1).optional(),
  })
  .refine((b) => Boolean(b.targetTicketId || b.targetTableId), {
    message: "targetTicketId or targetTableId required",
  });

@Controller()
export class TicketsIdLinesBatchMoveController {
  @Post("api/tickets/:id/lines/batch-move")
  @HttpCode(200)
  async postBatchMove(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.TICKETS_LINES);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const organizationId = requestOrganizationId();
        const sourceTicketId = httpReq.params.id;
        const body = batchMoveSchema.parse(httpReq.body ?? {});
        try {
          const result = await moveTicketLinesBatch(
            organizationId,
            sourceTicketId,
            body.lineIds,
            {
              targetTicketId: body.targetTicketId,
              targetTableId: body.targetTableId,
            },
            sessionActorName(session),
          );
          await recordFbAudit(
            {
              userId: session?.sub,
              request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
            },
            "Ticket",
            sourceTicketId,
            "MOVE_LINES_BATCH",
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