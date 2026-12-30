/** Lifted from nest/generated/tickets__id_discount.ts. Domain body unchanged. */
import { Controller, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { recalculateTicketTotals } from "@/lib/ticket-helpers";
import { requestOrganizationId } from "@/lib/request-organization";
import { resolveOperationAuthorization } from "@/lib/fnb-operation-authorization";
import {
  assertTicketHasNoPendingManagerRequests,
  ManagerRequestGuardError,
} from "@/lib/services/manager-request-guards.service";
import { recordFbAudit } from "@/lib/satellite-audit";
import {
  findTicketById,
  listTicketLines,
  setTicketDiscountAmountAzn,
  setTicketDiscountPercent,
} from "@/lib/ticket.service";
import { isBillableTicketLine } from "@/lib/ticket-line-billing";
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

const discountSchema = z
  .object({
    discountPercent: z.number().min(0).max(100).optional(),
    discountAmountAzn: z.number().positive().optional(),
    reason: z.string().min(1).max(200).optional(),
    managerConfirmation: z
      .object({
        login: z.string().min(1).max(80),
        pin: z.string().min(4).max(8),
      })
      .optional(),
  })
  .refine((b) => b.discountPercent != null || b.discountAmountAzn != null, {
    message: "discountPercent or discountAmountAzn required",
  })
  .refine((b) => !(b.discountPercent != null && b.discountAmountAzn != null), {
    message: "Use either percent or amount, not both",
  });


@Controller()
export class TicketsIdDiscountController {
  @Post("api/tickets/:id/discount")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    if (!(await enterFnbStaff(httpReq, httpRes))) return;
    try {
      const session = await fnbNestSession(httpReq);
      await runWithFnbTenant(session, async () => {
    const { id } = httpReq.params;
    const body = discountSchema.parse(httpReq.body);
    const organizationId = requestOrganizationId();

    const ticket = await findTicketById(id);
    if (!ticket || ticket.organizationId !== organizationId) {
      return sendJson(httpRes, { error: "Ticket not found" }, 404);
    }
    if (await denyPinTicketOutlet(session, ticket, httpRes, sendJson)) return;
    if (denyPinSessionCurrentOutlet(session, ticket.outletId, httpRes, sendJson)) return;
    if (!["OPEN", "HELD"].includes(ticket.status)) {
      return sendJson(httpRes, { error: "Ticket is closed" }, 400);
    }

    await assertTicketHasNoPendingManagerRequests(organizationId, id);

    const auth = await resolveOperationAuthorization({
      session,
      organizationId,
      outletId: ticket.outletId,
      operationType: "DISCOUNT",
      managerConfirmation: body.managerConfirmation ?? null,
    });
    if (auth.mode === "forbidden") {
      return sendJson(
        httpRes,
        { error: "Manager confirmation required", code: auth.code },
        403,
      );
    }

    const lines = await listTicketLines(id);
    const subtotal = lines.reduce((sum, line) => {
      if (!isBillableTicketLine(line)) return sum;
      return sum + line.qty * Number(line.unitPriceAzn);
    }, 0);

    const beforePercent = Number(ticket.discountPercent ?? 0);
    const beforeAmount = Number(ticket.discountAzn ?? 0);

    if (body.discountAmountAzn != null) {
      if (body.discountAmountAzn > subtotal + 0.001) {
        return sendJson(
          httpRes,
          { error: "Discount amount exceeds check total", code: "DISCOUNT_TOO_HIGH" },
          400,
        );
      }
      await setTicketDiscountAmountAzn(id, body.discountAmountAzn);
    } else if (body.discountPercent != null) {
      await setTicketDiscountPercent(id, body.discountPercent);
    }

    const updated = await recalculateTicketTotals(id);
    await recordFbAudit(
      { userId: session?.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
      "Ticket",
      id,
      "DISCOUNT",
      {
        discountPercent: body.discountPercent != null ? { from: beforePercent, to: body.discountPercent } : undefined,
        discountAmountAzn:
          body.discountAmountAzn != null ? { from: beforeAmount, to: body.discountAmountAzn } : undefined,
        reason: body.reason ?? null,
        totalAzn: updated ? Number(updated.totalAzn) : undefined,
      },
    );
    return sendJson(httpRes, updated);
      });
    } catch (err) {
      if (isManagerPinError(err)) {
        const session = await fnbNestSession(httpReq);
        return sendManagerPinJson(httpRes, sendJson, err, {
          userId: session?.sub,
          ticketId: httpReq.params.id,
          operation: "DISCOUNT",
        });
      }
      if (err instanceof ManagerRequestGuardError) {
        return sendJson(httpRes, { error: err.message, code: err.code }, err.httpStatus);
      }
      await sendRouteError(httpRes, err);
    }
  }
}