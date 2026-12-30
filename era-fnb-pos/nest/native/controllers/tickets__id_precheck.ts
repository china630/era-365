/** Persist web precheck as PrintJob type PRECHECK (floor tile orange state). */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { createPrintJob } from "@/lib/print-job";
import { requestOrganizationId } from "@/lib/request-organization";
import { findTicketById } from "@/lib/ticket.service";
import { enterFnbStaff, fnbNestSession, runWithFnbTenant, sendJson, sendRouteError } from "../../bridge";

@Controller()
export class TicketsIdPrecheckController {
  @Post("api/tickets/:id/precheck")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const denied = denyUnlessPermission(session, PERMISSIONS.TICKETS_OPEN);
        if (denied) return sendJson(httpRes, denied.body, denied.status);
        const { id } = httpReq.params;
        const ticket = await findTicketById(id);
        if (!ticket) return sendJson(httpRes, { error: "Ticket not found" }, 404);
        if (!["OPEN", "HELD"].includes(ticket.status)) {
          return sendJson(httpRes, { error: "Ticket is not open" }, 400);
        }
        const organizationId = requestOrganizationId();
        const existing = await createPrintJob({
          organizationId,
          ticketId: ticket.id,
          type: "PRECHECK",
          payload: { source: "web", at: new Date().toISOString() },
        });
        return sendJson(httpRes, { ticketId: ticket.id, printJobId: existing.id });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}