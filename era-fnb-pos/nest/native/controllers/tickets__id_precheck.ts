/** Persist web precheck as PrintJob type PRECHECK (floor tile orange state). */
import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { prisma } from "@/lib/prisma";
import { webPrecheckPrinterConfiguredFromJob } from "@/lib/precheck-printer";
import { requestOrganizationId } from "@/lib/request-organization";
import { resolvePrecheckPrinter } from "@/lib/precheck-print-routing";
import { getTicketDetailById } from "@/lib/ticket.service";
import { ticketOutletMatches } from "@/lib/ticket-outlet-guard";
import { renderPrecheckEscpos } from "@/lib/escpos/render-precheck";
import { mergeRelayPayload } from "@/lib/relay-print-payload";
import { buildPrecheckRenderV1 } from "@/lib/kitchen-render-v1";
import { resolveKitchenPrintLocale } from "@/lib/kitchen-print-locale";
import { ensureClientOp } from "@/lib/client-op";
import {
  enterFnbStaff,
  fnbNestSession,
  nestHeader,
  nestOutletId,
  runWithFnbTenant,
  sendJson,
  sendRouteError,
  requireOutletScopeForSession,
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
        const sessionOutletId = session
          ? await requireOutletScopeForSession(session, httpReq, httpRes, sendJson)
          : null;
        if (!sessionOutletId) return;
        const { id } = httpReq.params;
        const ticket = await getTicketDetailById(id);
        if (!ticket) return sendJson(httpRes, { error: "Ticket not found" }, 404);
        if (!ticketOutletMatches(ticket, sessionOutletId)) {
          return sendJson(httpRes, { error: "Ticket outlet mismatch", code: "OUTLET_MISMATCH" }, 403);
        }
        if (!["OPEN", "HELD"].includes(ticket.status)) {
          return sendJson(httpRes, { error: "Ticket is not open" }, 400);
        }
        const organizationId = requestOrganizationId();
        const idempotencyKey = nestHeader(httpReq, "idempotency-key")?.trim() || undefined;
        const endpoint = "tickets.precheck";

        const { duplicate, body } = await ensureClientOp(organizationId, idempotencyKey, endpoint, async () => {
          const lines = (ticket.lines ?? [])
            .filter((line) => line.kitchenStatus !== "VOID")
            .map((line) => ({
              name: line.description,
              qty: line.qty,
              amount: Math.round(Number(line.unitPriceAzn) * line.qty * 100) / 100,
            }));
          const route = await resolvePrecheckPrinter({
            organizationId,
            outletId: ticket.outletId,
            deviceId: ticket.deviceId,
          });
          const printer = route.fnbPrinterId
            ? await prisma.fnbPrinter.findFirst({
                where: { id: route.fnbPrinterId, organizationId },
              })
            : null;
          const locale = await resolveKitchenPrintLocale(organizationId, ticket.outletId);
          const precheckLines = lines.map((l) => ({ qty: l.qty, name: l.name, amountAzn: l.amount }));
          const precheckRenderV1 =
            printer && route.fnbPrinterId
              ? buildPrecheckRenderV1({
                  tableCode: ticket.table?.code ?? null,
                  waiter: ticket.waiterLabel,
                  guests: ticket.covers,
                  lines: precheckLines,
                  totalAzn: Number(ticket.totalAzn),
                  reprint: false,
                  copy: false,
                  widthMm: printer.widthMm,
                  codePage: printer.codePage,
                  locale,
                })
              : null;
          const payloadB64 =
            printer && route.fnbPrinterId
              ? renderPrecheckEscpos({
                  tableCode: ticket.table?.code ?? null,
                  waiter: ticket.waiterLabel,
                  guests: ticket.covers,
                  lines: precheckLines,
                  totalAzn: Number(ticket.totalAzn),
                  reprint: false,
                  copy: false,
                  widthMm: printer.widthMm,
                  codePage: printer.codePage,
                }).toString("base64")
              : null;
          const hasRelay = Boolean(route.fnbPrinterId && route.relayDeviceId && (payloadB64 || precheckRenderV1));
          const meta = {
            source: "web",
            at: new Date().toISOString(),
            covers: ticket.covers,
            totalAzn: Number(ticket.totalAzn),
            lines,
            locale,
          };
          const created = await prisma.printJob.create({
            data: {
              organizationId,
              ticketId: ticket.id,
              type: "PRECHECK",
              status: hasRelay ? "QUEUED" : "FAILED",
              fnbPrinterId: route.fnbPrinterId,
              relayDeviceId: hasRelay ? route.relayDeviceId : null,
              relayStatus: hasRelay ? "PENDING" : null,
              clientOpId: idempotencyKey ?? null,
              lastError: hasRelay
                ? null
                : route.fnbPrinterId
                  ? "Printer relay not configured"
                  : "Precheck printer not configured",
              payload:
                hasRelay && route.fnbPrinterId && payloadB64
                  ? mergeRelayPayload(meta, payloadB64, route.fnbPrinterId, { precheckRenderV1 })
                  : meta,
            },
          });
          await prisma.printJob.update({
            where: { id: created.id },
            data: { clientPrintJobId: created.id },
          });
          return {
            ticketId: ticket.id,
            printJobId: created.id,
            /** True only when this request queued relay delivery (#256 fields on PrintJob). */
            printerConfigured: webPrecheckPrinterConfiguredFromJob(created),
            replayed: false,
          };
        });

        return sendJson(httpRes, { ...body, replayed: duplicate });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}