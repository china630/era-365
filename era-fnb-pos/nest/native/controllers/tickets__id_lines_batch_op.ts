import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { recordFbAudit } from "@/lib/satellite-audit";
import { requestOrganizationId } from "@/lib/request-organization";
import { sessionActorName } from "@/lib/session";
import {
  applyTicketLineOpsBatch,
} from "@/lib/services/ticket-line-batch-op.service";
import { TicketLineOpError } from "@/lib/services/ticket-line-op.service";
import { ManagerPinError } from "@/lib/services/ticket-payments.service";
import {
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const batchSchema = z.object({
  managerPin: z.string().min(4).max(8).optional(),
  items: z
    .array(
      z.object({
        lineId: z.string().min(1),
        op: z.enum(["VOID", "IKRAM", "ZAY"]),
        reasonId: z.string().min(1).max(64).optional(),
      }),
    )
    .min(1)
    .max(64),
});

@Controller()
export class TicketsIdLinesBatchOpController {
  @Post("api/tickets/:id/lines/batch-op")
  @HttpCode(200)
  async postBatchOp(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const body = batchSchema.parse(httpReq.body ?? {});
        const opKind = body.items[0]!.op;
        const permission =
          opKind === "IKRAM" ? PERMISSIONS.TICKETS_IKRAM : PERMISSIONS.TICKETS_VOID;
        const denied = denyUnlessPermission(session, permission);
        if (denied) return sendJson(httpRes, denied.body, denied.status);

        const { id } = httpReq.params;
        const organizationId = requestOrganizationId();
        const actor = sessionActorName(session) ?? session?.sub?.trim() ?? "staff";

        const result = await applyTicketLineOpsBatch(
          id,
          organizationId,
          actor,
          body.items,
          body.managerPin,
        );

        await recordFbAudit(
          {
            userId: session?.sub,
            request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
          },
          "Ticket",
          id,
          "LINE_OP_BATCH",
          { count: body.items.length, ops: body.items.map((i) => i.op) },
        );

        return sendJson(httpRes, result);
      });
    } catch (err) {
      if (err instanceof ManagerPinError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, 401);
      }
      if (err instanceof TicketLineOpError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
      }
      await sendRouteError(httpRes, err);
    }
  }
}