/** Merge another open ticket into this one (F3 stub). */
import { Controller, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { resolveOperationAuthorization } from "@/lib/fnb-operation-authorization";
import {
  assertTicketHasNoPendingManagerRequests,
  ManagerRequestGuardError,
} from "@/lib/services/manager-request-guards.service";
import { findOpenTicketInOrg } from "@/lib/ticket.service";
import { requestOrganizationId } from "@/lib/request-organization";
import { mergeTicketsIntoTarget } from "@/lib/services/ticket-merge.service";
import { recordFbAudit } from "@/lib/satellite-audit";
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

const bodySchema = z.object({
  sourceTicketId: z.string().min(1),
  managerConfirmation: z
    .object({
      login: z.string().min(1).max(80),
      pin: z.string().min(4).max(8),
    })
    .optional(),
});

@Controller()
export class TicketsIdMergeController {
  @Post("api/tickets/:id/merge")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
        const organizationId = requestOrganizationId();
        const targetTicketId = httpReq.params.id;
        const body = bodySchema.parse(httpReq.body ?? {});
        const target = await findOpenTicketInOrg(targetTicketId, organizationId);
        if (!target) return sendJson(httpRes, { error: "Open ticket required" }, 400);
        if (await denyPinTicketOutlet(session, target, httpRes, sendJson)) return;
        if (denyPinSessionCurrentOutlet(session, target.outletId, httpRes, sendJson)) return;
        await assertTicketHasNoPendingManagerRequests(organizationId, targetTicketId);
        const auth = await resolveOperationAuthorization({
          session,
          organizationId,
          outletId: target.outletId,
          operationType: "MERGE_TABLES",
          managerConfirmation: body.managerConfirmation ?? null,
        });
        if (auth.mode === "forbidden") {
          return sendJson(
            httpRes,
            { error: "Manager confirmation required", code: auth.code },
            403,
          );
        }
        try {
          const result = await mergeTicketsIntoTarget(
            organizationId,
            targetTicketId,
            body.sourceTicketId,
          );
          await recordFbAudit(
            {
              userId: session?.sub,
              request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
            },
            "Ticket",
            targetTicketId,
            "MERGE",
            result,
          );
          return sendJson(httpRes, result);
        } catch (err) {
          const message = err instanceof Error ? err.message : "Merge failed";
          return sendJson(httpRes, { error: message }, 400);
        }
      });
    } catch (err) {
      if (isManagerPinError(err)) {
        const session = await fnbNestSession(httpReq);
        return sendManagerPinJson(httpRes, sendJson, err, {
          userId: session?.sub,
          ticketId: httpReq.params.id,
          operation: "MERGE_TABLES",
        });
      }
      if (err instanceof ManagerRequestGuardError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
      }
      await sendRouteError(httpRes, err);
    }
  }
}