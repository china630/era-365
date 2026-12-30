/** Persist web precheck as PrintJob type PRECHECK (floor tile orange state). */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { prisma } from "@/lib/prisma";
import { requestOrganizationId } from "@/lib/request-organization";
import { resolvePrecheckPrinter } from "@/lib/precheck-print-routing";
import { getTicketDetailById } from "@/lib/ticket.service";
import { ticketOutletMatches } from "@/lib/ticket-outlet-guard";
import {
  enterFnbStaff,
  fnbNestSession,
  nestOutletId,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
} from "../../bridge";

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
        const ticket = await getTicketDetailById(id);
        if (!ticket) return sendJson(httpRes, { error: "Ticket not found" }, 404);
        const sessionOutletId = session?.outletId?.trim() || nestOutletId(httpReq);
        if (!ticketOutletMatches(ticket, sessionOutletId)) {
          return sendJson(httpRes, { error: "Ticket outlet mismatch", code: "OUTLET_MISMATCH" }, 403);
        }
        if (!["OPEN", "HELD"].includes(ticket.status)) {
          return sendJson(httpRes, { error: "Ticket is not open" }, 400);
        }
        const organizationId = requestOrganizationId();
        const lines = (ticket.lines ?? [])
          .filter((line) => line.kitchenStatus !== "VOID")
          .map((line) => ({
            name: line.description,
            qty: line.qty,
            amount: Math.round(Number(line.unitPriceAzn) * line.qty * 100) / 100,
          }));
        const idempotencyKey =
          typeof httpReq.headers["idempotency-key"] === "string"
            ? httpReq.headers["idempotency-key"]
            : `precheck:${ticket.id}:${new Date().toISOString().slice(0, 16)}`;
        const existingJob = await prisma.printJob.findFirst({
          where: { organizationId, clientPrintJobId: idempotencyKey },
        });
        if (existingJob) {
          return sendJson(httpRes, { ticketId: ticket.id, printJobId: existingJob.id, replayed: true });
        }
        const route = await resolvePrecheckPrinter({
          organizationId,
          outletId: ticket.outletId,
          deviceId: ticket.deviceId,
        });
        const hasRelay = Boolean(route.fnbPrinterId && route.relayDeviceId);
        const created = await prisma.printJob.create({
          data: {
            organizationId,
            ticketId: ticket.id,
            type: "PRECHECK",
            status: hasRelay ? "QUEUED" : "QUEUED",
            fnbPrinterId: route.fnbPrinterId,
            relayDeviceId: hasRelay ? route.relayDeviceId : null,
            relayStatus: hasRelay ? "PENDING" : null,
            clientOpId: idempotencyKey,
            clientPrintJobId: idempotencyKey,
            lastError: route.fnbPrinterId ? null : "Precheck printer not configured",
            payload: {
              source: "web",
              at: new Date().toISOString(),
              covers: ticket.covers,
              totalAzn: Number(ticket.totalAzn),
              lines,
            },
          },
        });
        return sendJson(httpRes, {
          ticketId: ticket.id,
          printJobId: created.id,
          printerConfigured: Boolean(route.fnbPrinterId),
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}