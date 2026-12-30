/** Cancel an unpaid check — requires tickets.void or manager confirmation (ADR 25.1 / 11.6.4). */
import { Controller, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { releaseTableForTicket } from "@/lib/ticket-helpers";
import { recordFbAudit } from "@/lib/satellite-audit";
import { findTicketWithLines, markTicketVoided, voidAllLiveTicketLines } from "@/lib/ticket.service";
import { resolveOperationAuthorization } from "@/lib/fnb-operation-authorization";
import { assertTicketHasNoPendingManagerRequests } from "@/lib/services/manager-request-guards.service";
import { ManagerRequestGuardError } from "@/lib/services/manager-request-guards.service";
import { requestOrganizationId } from "@/lib/request-organization";
import { z } from "zod";
import { isManagerPinError, sendManagerPinJson } from "@/lib/manager-pin-http";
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

const voidBodySchema = z.object({
  reason: z.string().trim().max(500).optional(),
  managerConfirmation: z
    .object({
      login: z.string().min(1).max(80),
      pin: z.string().min(4).max(8),
    })
    .optional(),
});


@Controller()
export class TicketsIdVoidController {
  @Post("api/tickets/:id/void")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
    const body = voidBodySchema.parse(httpReq.body ?? {});
    const { id } = httpReq.params;
    const organizationId = requestOrganizationId();
    const ticket = await findTicketWithLines(id);
    if (!ticket || ticket.organizationId !== organizationId) {
      return sendJson(httpRes, { error: "Ticket not found" }, 404);
    }
    if (await denyPinTicketOutlet(session, ticket, httpRes, sendJson)) return;
    if (denyPinSessionCurrentOutlet(session, ticket.outletId, httpRes, sendJson)) return;
    if (!["OPEN", "HELD"].includes(ticket.status)) {
      return sendJson(httpRes, { error: "Ticket is not open" }, 400);
    }

    await assertTicketHasNoPendingManagerRequests(organizationId, id);

    const auth = await resolveOperationAuthorization({
      session,
      organizationId,
      outletId: ticket.outletId,
      operationType: "VOID_CHECK",
      managerConfirmation: body.managerConfirmation ?? null,
    });
    if (auth.mode === "forbidden") {
      return sendJson(
        httpRes,
        { error: "Manager confirmation required", code: auth.code },
        403,
      );
    }

    await voidAllLiveTicketLines(id);
    await markTicketVoided(id);
    await releaseTableForTicket(id, ticket.tableId);
    await recordFbAudit(
      { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
      "Ticket",
      id,
      "VOID",
      {
        reason: body.reason?.trim() || "till correction",
        confirmMethod: auth.mode === "manager_pin" ? "manager_pin" : "self",
      },
    );

    return sendJson(httpRes, { id, status: "VOID", released: true });
  
      });
    } catch (err) {
      if (isManagerPinError(err)) {
        const session = await fnbNestSession(httpReq);
        return sendManagerPinJson(httpRes, sendJson, err, {
          userId: session?.sub,
          ticketId: httpReq.params.id,
          operation: "VOID_CHECK",
        });
      }
      if (err instanceof ManagerRequestGuardError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
      }
      await sendRouteError(httpRes, err);
    }
  }
}