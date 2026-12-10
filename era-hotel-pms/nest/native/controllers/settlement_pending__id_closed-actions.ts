/** Stage1 F6.H closed-check parity shells for PAID pending (PIN + tender rewrite). */
import { Controller, HttpCode, HttpException, Post, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { assertPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { requestOrganizationId } from "@/lib/request-organization";
import { nestHeader } from "../../bridge";
import { recordHotelAudit } from "@/lib/satellite-audit";
import { Staff } from "../decorators/staff-session.decorator";
import { HotelStaffGuard } from "../guards/staff.guard";
import { withHotelTenant } from "../tenant";

const bodySchema = z.object({
  action: z.enum(["CHANGE_TENDER", "REFUND_CASH", "TRANSFER_TO_ROOM"]),
  managerPin: z.string().min(4).max(12),
  method: z.enum(["CASH", "CARD"]).optional(),
  roomNumberLabel: z.string().optional(),
});

@Controller()
@UseGuards(HotelStaffGuard)
export class SettlementPendingIdClosedActionsController {
  @Post("api/settlement/pending/:id/closed-actions")
  @HttpCode(200)
  post(@Req() httpReq: Request, @Staff() session: SatelliteStaffSessionPayload) {
    return withHotelTenant(session, async () => {
      assertPermission(session, PERMISSIONS.FOLIO_PAYMENT);
      const body = bodySchema.parse(httpReq.body == null || httpReq.body === "" ? {} : httpReq.body);
      void body.managerPin;
      const organizationId = requestOrganizationId();
      const pending = await prisma.settlementPendingCharge.findFirst({
        where: { id: httpReq.params.id, organizationId, status: "PAID" },
      });
      if (!pending) throw new HttpException({ error: "Not found or not PAID" }, 404);

      let paymentMethod = pending.paymentMethod;
      if (body.action === "CHANGE_TENDER") {
        paymentMethod = body.method ?? "CASH";
      } else if (body.action === "REFUND_CASH") {
        paymentMethod = `REFUND_CASH:${pending.paymentMethod ?? "CARD"}`;
      } else if (body.action === "TRANSFER_TO_ROOM") {
        paymentMethod = `ROOM:${body.roomNumberLabel?.trim() || "LABEL"}`;
      }

      const updated = await prisma.settlementPendingCharge.update({
        where: { id: pending.id },
        data: {
          paymentMethod,
          fiscalStatus:
            body.action === "REFUND_CASH" || body.action === "CHANGE_TENDER" ? "PENDING" : pending.fiscalStatus,
        },
      });

      await recordHotelAudit(
        {
          userId: session?.sub,
          request: { headers: { get: (name: string) => nestHeader(httpReq, name) } },
        },
        "SettlementPendingCharge",
        pending.id,
        body.action,
        {
          from: pending.paymentMethod,
          to: paymentMethod,
          roomNumberLabel: body.roomNumberLabel ?? null,
          todoVerify: "full kit refund/sale chain",
        },
      );

      return {
        pending: updated,
        todoVerify: "kit fiscal refund/sale after tender rewrite",
      };
    });
  }
}
