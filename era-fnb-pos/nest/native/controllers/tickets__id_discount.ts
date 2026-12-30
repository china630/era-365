/** Lifted from nest/generated/tickets__id_discount.ts. Domain body unchanged. */
import { Controller, Post, HttpCode, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { recalculateTicketTotals } from "@/lib/ticket-helpers";
import { denyUnlessPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { recordFbAudit } from "@/lib/satellite-audit";
import {
  findTicketById,
  listTicketLines,
  setTicketDiscountAmountAzn,
  setTicketDiscountPercent,
} from "@/lib/ticket.service";
import { isBillableTicketLine } from "@/lib/ticket-line-billing";
import {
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
    const denied = denyUnlessPermission(session, PERMISSIONS.TICKETS_DISCOUNT);
    if (denied) return sendJson(httpRes, denied.body, denied.status);

    const { id } = httpReq.params;
    const body = discountSchema.parse(httpReq.body);

    const ticket = await findTicketById(id);
    if (!ticket) {
      return sendJson(httpRes, { error: "Ticket not found" }, 404);
    }
    if (!["OPEN", "HELD"].includes(ticket.status)) {
      return sendJson(httpRes, { error: "Ticket is closed" }, 400);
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
      await sendRouteError(httpRes, err);
    }
  }
}