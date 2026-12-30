/** Cross-outlet check transfer preview and execute (ADR 25.2). */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { resolveOperationAuthorization } from "@/lib/fnb-operation-authorization";
import {
  assertTicketHasNoPendingManagerRequests,
  ManagerRequestGuardError,
} from "@/lib/services/manager-request-guards.service";
import {
  executeOutletTransfer,
  previewOutletTransfer,
} from "@/lib/services/ticket-outlet-transfer.service";
import { TicketOutletTransferError } from "@/lib/services/ticket-outlet-transfer-error";
import { requestOrganizationId } from "@/lib/request-organization";
import { findOpenTicketInOrg } from "@/lib/ticket.service";
import { isManagerPinError, sendManagerPinJson } from "@/lib/manager-pin-http";
import { sessionActorName } from "@/lib/session";
import {
  denyPinSessionCurrentOutlet,
  denyPinTicketOutlet,
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

const transferSchema = z.object({
  mode: z.enum(["FULL_TABLE", "MERGE", "LINES"]),
  targetOutletId: z.string().min(1),
  targetTableId: z.string().optional(),
  targetTicketId: z.string().optional(),
  lineIds: z.array(z.string()).optional(),
  managerConfirmation: z
    .object({
      login: z.string().min(1).max(80),
      pin: z.string().min(4).max(8),
    })
    .optional(),
});

function operationTypeForMode(mode: string) {
  if (mode === "FULL_TABLE") return "TRANSFER_OUTLET_TABLE" as const;
  if (mode === "MERGE") return "TRANSFER_OUTLET_MERGE" as const;
  return "TRANSFER_OUTLET_LINES" as const;
}

@Controller()
export class TicketsIdTransferController {
  @Post("api/tickets/:id/transfer/preview")
  @HttpCode(200)
  async preview(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const body = transferSchema.parse(httpReq.body ?? {});
        const organizationId = requestOrganizationId();
        const ticket = await findOpenTicketInOrg(httpReq.params.id, organizationId);
        if (!ticket) return sendJson(httpRes, { error: "Not found" }, 404);
        if (await denyPinTicketOutlet(session, ticket, httpRes, sendJson)) return;
        if (denyPinSessionCurrentOutlet(session, ticket.outletId, httpRes, sendJson)) return;
        const preview = await previewOutletTransfer({
          organizationId,
          sourceTicketId: ticket.id,
          mode: body.mode,
          targetOutletId: body.targetOutletId,
          targetTableId: body.targetTableId,
          targetTicketId: body.targetTicketId,
          lineIds: body.lineIds,
        });
        return sendJson(httpRes, { preview });
      });
    } catch (err) {
      if (err instanceof TicketOutletTransferError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
      }
      await sendRouteError(httpRes, err);
    }
  }

  @Post("api/tickets/:id/transfer")
  @HttpCode(200)
  async transfer(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const body = transferSchema.parse(httpReq.body ?? {});
        const organizationId = requestOrganizationId();
        const ticket = await findOpenTicketInOrg(httpReq.params.id, organizationId);
        if (!ticket) return sendJson(httpRes, { error: "Not found" }, 404);
        if (await denyPinTicketOutlet(session, ticket, httpRes, sendJson)) return;
        if (denyPinSessionCurrentOutlet(session, ticket.outletId, httpRes, sendJson)) return;
        await assertTicketHasNoPendingManagerRequests(organizationId, ticket.id);

        const operationType = operationTypeForMode(body.mode);
        const auth = await resolveOperationAuthorization({
          session,
          organizationId,
          outletId: ticket.outletId,
          operationType,
          managerConfirmation: body.managerConfirmation ?? null,
        });
        if (auth.mode === "forbidden") {
          return sendJson(
            httpRes,
            { error: "Manager confirmation required", code: auth.code },
            403,
          );
        }

        const openedBy = await sessionActorName(session);
        const idempotencyKey = nestHeader(httpReq, "idempotency-key")?.trim() || undefined;
        const result = await executeOutletTransfer({
          organizationId,
          sourceTicketId: ticket.id,
          mode: body.mode,
          targetOutletId: body.targetOutletId,
          targetTableId: body.targetTableId,
          targetTicketId: body.targetTicketId,
          lineIds: body.lineIds,
          waiterLabel: ticket.waiterLabel,
          openedBy,
          idempotencyKey,
          actorStaffCode: session?.sub ?? null,
        });
        return sendJson(httpRes, result);
      });
    } catch (err) {
      if (isManagerPinError(err)) {
        const session = await fnbNestSession(httpReq);
        return sendManagerPinJson(httpRes, sendJson, err, {
          userId: session?.sub,
          ticketId: httpReq.params.id,
          operation: "TRANSFER_OUTLET",
        });
      }
      if (err instanceof ManagerRequestGuardError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
      }
      if (err instanceof TicketOutletTransferError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
      }
      await sendRouteError(httpRes, err);
    }
  }
}