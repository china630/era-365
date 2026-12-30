/** Lifted from nest/generated/tickets__id_move.ts. Domain body unchanged. */
import { Controller, Get, Post, Put, Patch, Delete, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { resolveOperationAuthorization } from "@/lib/fnb-operation-authorization";
import {
  assertTicketHasNoPendingManagerRequests,
  ManagerRequestGuardError,
} from "@/lib/services/manager-request-guards.service";
import { requestOrganizationId } from "@/lib/request-organization";
import { recordFbAudit } from "@/lib/satellite-audit";
import { findOpenTicketInOrg, findPosTableInOutlet, moveTicketToTable } from "@/lib/ticket.service";
import { enqueueKitchenMoveChit } from "@/lib/kitchen-aux-print.service";
import { prisma } from "@/lib/prisma";
import { isManagerPinError, sendManagerPinJson } from "@/lib/manager-pin-http";
import {
  denyPinSessionCurrentOutlet,
  denyPinTicketOutlet,
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  nestQuery,
  readNestForm,
  rejectMissingAgency,
  runWithFnbTenant,
  runWithStaffTenantIfPresent,
  sendBytes,
  sendJson,
  sendRouteError,
} from "../../bridge";

const bodySchema = z.object({
  tableId: z.string().min(1),
  managerConfirmation: z
    .object({
      login: z.string().min(1).max(80),
      pin: z.string().min(4).max(8),
    })
    .optional(),
});


@Controller()
export class TicketsIdMoveController {
  @Post("api/tickets/:id/move")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      const web = await runWithFnbTenant(session, async () => {
              

  
    const { id } = httpReq.params;
    const body = bodySchema.parse(httpReq.body);
    const organizationId = requestOrganizationId();
    const ticket = await findOpenTicketInOrg(id, organizationId);
    if (!ticket || !["OPEN", "HELD"].includes(ticket.status)) {
      return sendJson(httpRes, { error: "Open ticket required" }, 400);
    }
    if (await denyPinTicketOutlet(session, ticket, httpRes, sendJson)) return;
    if (denyPinSessionCurrentOutlet(session, ticket.outletId, httpRes, sendJson)) return;
    await assertTicketHasNoPendingManagerRequests(organizationId, id);
    const auth = await resolveOperationAuthorization({
      session,
      organizationId,
      outletId: ticket.outletId,
      operationType: "MOVE_TABLE",
      managerConfirmation: body.managerConfirmation ?? null,
    });
    if (auth.mode === "forbidden") {
      return sendJson(
        httpRes,
        { error: "Manager confirmation required", code: auth.code },
        403,
      );
    }
    const table = await findPosTableInOutlet(body.tableId, ticket.outletId);
    if (!table) return sendJson(httpRes, { error: "Table is not on this outlet" }, 404);
    if (table.currentTicketId && table.currentTicketId !== id) {
      return sendJson(httpRes, { error: "Table already has an open check" }, 409);
    }
    await moveTicketToTable(id, table.id);
    const movedLines = await prisma.ticketLine.findMany({
      where: {
        ticketId: id,
        organizationId,
        kitchenStatus: { notIn: ["NEW", "VOID"] },
      },
      select: { id: true },
    });
    await enqueueKitchenMoveChit({
      organizationId,
      ticketId: id,
      lineIds: movedLines.map((l) => l.id),
    });
    await recordFbAudit({ userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } }, "Ticket", id, "MOVE_TABLE", {
      fromTableId: ticket.tableId,
      toTableId: table.id,
    });
    return sendJson(httpRes, { ticketId: id, tableId: table.id });
  
      });
    } catch (err) {
      if (isManagerPinError(err)) {
        const session = await fnbNestSession(httpReq);
        return sendManagerPinJson(httpRes, sendJson, err, {
          userId: session?.sub,
          ticketId: httpReq.params.id,
          operation: "MOVE_TABLE",
        });
      }
      if (err instanceof ManagerRequestGuardError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
      }
      await sendRouteError(httpRes, err);
    }
  }
}
