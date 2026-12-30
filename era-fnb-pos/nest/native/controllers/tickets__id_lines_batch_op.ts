import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { denyUnlessPermission } from "@/lib/auth/require";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { recordFbAudit } from "@/lib/satellite-audit";
import { requestOrganizationId } from "@/lib/request-organization";
import { sessionActorName } from "@/lib/session";
import { findTicketById } from "@/lib/ticket.service";
import { ticketOutletMatches } from "@/lib/ticket-outlet-guard";
import {
  applyTicketLineOpsBatch,
  TicketLineOpError,
} from "@/lib/services/ticket-line-op.service";
import { ManagerPinError } from "@/lib/services/ticket-payments.service";
import {
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  nestOutletId,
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
        qty: z.number().int().positive().optional(),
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

        for (const item of body.items) {
          const permission =
            item.op === "IKRAM" ? PERMISSIONS.TICKETS_IKRAM : PERMISSIONS.TICKETS_VOID;
          if (!session || !sessionHasFnbPermission(session, permission)) {
            return sendJson(
              httpRes,
              { error: "Missing permission for batch item", code: "PERMISSION_DENIED" },
              403,
            );
          }
        }

        const { id } = httpReq.params;
        const organizationId = requestOrganizationId();
        const ticket = await findTicketById(id);
        if (!ticket) {
          return sendJson(httpRes, { error: "Ticket not found", code: "NOT_FOUND" }, 404);
        }
        const sessionOutletId = session?.outletId?.trim() || nestOutletId(httpReq);
        if (!ticketOutletMatches(ticket, sessionOutletId)) {
          return sendJson(httpRes, { error: "Ticket outlet mismatch", code: "OUTLET_MISMATCH" }, 403);
        }

        const actor = sessionActorName(session) ?? session?.sub?.trim() ?? "staff";

        const result = await applyTicketLineOpsBatch(
          id,
          organizationId,
          actor,
          body.items,
          body.managerPin,
        );

        const auditCtx = {
          userId: session?.sub,
          request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        };
        for (const item of body.items) {
          const line = result.lines.find((l) => l.id === item.lineId);
          await recordFbAudit(auditCtx, "TicketLine", item.lineId, "LINE_OP", {
            ticketId: id,
            op: item.op,
            reasonId: item.reasonId ?? null,
            lineName: line?.description ?? null,
            qty: item.qty ?? line?.qty ?? null,
            managerStaffCode: result.manager?.staffCode ?? null,
            batch: true,
          });
        }

        return sendJson(httpRes, result);
      });
    } catch (err) {
      if (err instanceof ManagerPinError) {
        const status = err.code === "PIN_LOCKED" ? 429 : 401;
        return sendJson(httpRes, { error: err.message, code: err.code }, status);
      }
      if (err instanceof TicketLineOpError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
      }
      await sendRouteError(httpRes, err);
    }
  }
}