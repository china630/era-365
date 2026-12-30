/** Stage1 F3 — line ops VOID / IKRAM / ZAY with reason + manager confirmation (ADR 25.1). */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { resolveOperationAuthorization } from "@/lib/fnb-operation-authorization";
import { recordFbAudit } from "@/lib/satellite-audit";
import { requestOrganizationId } from "@/lib/request-organization";
import { sessionActorName } from "@/lib/session";
import { findTicketById, findTicketLineOnTicket } from "@/lib/ticket.service";
import {
  applyTicketLineOp,
  TicketLineOpError,
} from "@/lib/services/ticket-line-op.service";
import { isManagerPinError, sendManagerPinJson } from "@/lib/manager-pin-http";
import { ManagerRequestGuardError } from "@/lib/services/manager-request-guards.service";
import type { ManagerOperationType } from "@/lib/manager-operation-types";
import {
  denyPinTicketOutlet,
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";
import { prisma } from "@/lib/prisma";

const opSchema = z.object({
  op: z.enum(["VOID", "IKRAM", "ZAY"]),
  reasonId: z.string().min(1).max(64).optional(),
  managerPin: z.string().min(4).max(8).optional(),
  managerConfirmation: z
    .object({
      login: z.string().min(1).max(80),
      pin: z.string().min(4).max(8),
    })
    .optional(),
  qty: z.number().int().positive().optional(),
});

function lineOpType(op: "VOID" | "IKRAM" | "ZAY"): ManagerOperationType {
  if (op === "IKRAM") return "IKRAM";
  if (op === "ZAY") return "ZAYI";
  return "VOID_LINE";
}

@Controller()
export class TicketsIdLinesLineIdOpController {
  @Post("api/tickets/:id/lines/:lineId/op")
  @HttpCode(200)
  async postLineOp(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const body = opSchema.parse(httpReq.body);
        const { id, lineId } = httpReq.params;
        const organizationId = requestOrganizationId();
        const ticket = await findTicketById(id);
        if (!ticket || ticket.organizationId !== organizationId) {
          return sendJson(httpRes, { error: "Ticket not found" }, 404);
        }
        if (await denyPinTicketOutlet(session, ticket, httpRes, sendJson)) return;

        let reasonRequiresManager = false;
        if (body.reasonId?.trim()) {
          const reason = await prisma.lineOpReason.findFirst({
            where: {
              id: body.reasonId.trim(),
              organizationId,
              active: true,
            },
            select: { requiresManager: true },
          });
          reasonRequiresManager = reason?.requiresManager === true;
        }

        const opType = lineOpType(body.op);
        const auth = await resolveOperationAuthorization({
          session,
          organizationId,
          outletId: ticket.outletId,
          operationType: opType,
          managerConfirmation: body.managerConfirmation ?? null,
          forceManagerPin: reasonRequiresManager,
        });
        if (auth.mode === "forbidden") {
          return sendJson(
            httpRes,
            { error: "Manager confirmation required", code: auth.code },
            403,
          );
        }

        const actor = sessionActorName(session) ?? session?.sub?.trim() ?? "staff";

        const line = await findTicketLineOnTicket(id, lineId);
        const fired = line && line.kitchenStatus !== "NEW";
        if (
          fired &&
          body.op === "VOID" &&
          auth.mode === "self" &&
          (!session || !sessionHasFnbPermission(session, PERMISSIONS.TICKETS_VOID))
        ) {
          return sendJson(
            httpRes,
            { error: "Fired line requires void permission", code: "FNB_FIRED_LINE" },
            403,
          );
        }

        const result = await applyTicketLineOp(id, lineId, organizationId, actor, {
          ...body,
          skipManagerPinVerification: auth.mode === "manager_pin",
        });

        await recordFbAudit(
          {
            userId: session?.sub,
            request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
          },
          "TicketLine",
          lineId,
          "LINE_OP",
          {
            ticketId: id,
            op: body.op,
            reasonId: body.reasonId ?? null,
            lineName: line?.description ?? null,
            confirmMethod:
              auth.mode === "manager_pin" ? "manager_pin" : auth.mode === "self" ? "self" : "unknown",
          },
        );

        return sendJson(httpRes, result);
      });
    } catch (err) {
      if (isManagerPinError(err)) {
        const session = await fnbNestSession(httpReq);
        return sendManagerPinJson(httpRes, sendJson, err, {
          userId: session?.sub,
          ticketId: httpReq.params.id,
          operation: "LINE_OP",
        });
      }
      if (err instanceof ManagerRequestGuardError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
      }
      if (err instanceof TicketLineOpError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
      }
      await sendRouteError(httpRes, err);
    }
  }
}