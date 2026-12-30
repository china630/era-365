import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { sessionHasFnbPermission } from "@/lib/auth/permission-check";
import { PERMISSIONS } from "@/lib/auth/permissions";
import type { ManagerOperationType } from "@/lib/manager-operation-types";
import { operationAlwaysNeedsManagerPin } from "@/lib/manager-operation-types";
import { resolveOperationAuthorization } from "@/lib/fnb-operation-authorization";
import { isManagerPinError, sendManagerPinJson } from "@/lib/manager-pin-http";
import { recordFbAudit } from "@/lib/satellite-audit";
import { requestOrganizationId } from "@/lib/request-organization";
import { sessionActorName } from "@/lib/session";
import { findTicketById } from "@/lib/ticket.service";
import { ticketOutletMatches } from "@/lib/ticket-outlet-guard";
import {
  applyTicketLineOpsBatch,
  TicketLineOpError,
} from "@/lib/services/ticket-line-op.service";
import { ManagerRequestGuardError } from "@/lib/services/manager-request-guards.service";
import {
  denyPinSessionCurrentOutlet,
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  nestOutletId,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const batchSchema = z.object({
  /** @deprecated Use managerConfirmation (login + PIN). */
  managerPin: z.string().min(4).max(8).optional(),
  managerConfirmation: z
    .object({
      login: z.string().min(1).max(80),
      pin: z.string().min(4).max(8),
    })
    .optional(),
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

function batchPrimaryOperation(items: z.infer<typeof batchSchema>["items"]): ManagerOperationType {
  if (items.some((item) => item.op === "IKRAM")) return "IKRAM";
  if (items.some((item) => item.op === "ZAY")) return "ZAYI";
  return "VOID_LINE";
}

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
        if (denyPinSessionCurrentOutlet(session, ticket.outletId, httpRes, sendJson)) return;

        const needsForcedPin = body.items.some((item) => item.op === "IKRAM" || item.op === "ZAY");
        const needsVoidManager = body.items.some(
          (item) =>
            item.op === "VOID" && (!session || !sessionHasFnbPermission(session, PERMISSIONS.TICKETS_VOID)),
        );

        let verifiedManager:
          | Awaited<
              ReturnType<typeof resolveOperationAuthorization>
            > extends { mode: "manager_pin"; manager: infer M }
            ? M
            : never
          | undefined;
        let skipManagerPin = false;

        if (needsForcedPin || needsVoidManager) {
          if (body.managerPin && !body.managerConfirmation) {
            return sendJson(
              httpRes,
              { error: "Manager login and PIN required", code: "MANAGER_CONFIRMATION_REQUIRED" },
              403,
            );
          }
          const operationType = batchPrimaryOperation(body.items);
          const auth = await resolveOperationAuthorization({
            session,
            organizationId,
            outletId: ticket.outletId,
            operationType,
            managerConfirmation: body.managerConfirmation,
            forceManagerPin: needsForcedPin || operationAlwaysNeedsManagerPin(operationType),
          });
          if (auth.mode === "forbidden") {
            return sendJson(httpRes, { error: "Manager confirmation required", code: auth.code }, 403);
          }
          if (auth.mode === "manager_pin") {
            verifiedManager = auth.manager;
            skipManagerPin = true;
          }
        }

        const actor = sessionActorName(session) ?? session?.sub?.trim() ?? "staff";

        const result = await applyTicketLineOpsBatch(id, organizationId, actor, body.items, {
          verifiedManager,
          skipManagerPin,
        });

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
      const session = await fnbNestSession(httpReq);
      if (isManagerPinError(err)) {
        return sendManagerPinJson(httpRes, sendJson, err, {
          userId: session?.sub,
          ticketId: httpReq.params.id,
          operation: "batch-op",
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