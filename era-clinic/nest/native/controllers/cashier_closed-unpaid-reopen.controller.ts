import { Controller, HttpCode, Post, Req, UseGuards, HttpException } from "@nestjs/common";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import type { Request } from "express";
import { withClinicStaff, clinicBody } from "../../bridge";
import { z } from "zod";
import { handleRouteError, requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import {
  ClosedUnpaidReopenError,
  reopenClosedUnpaidLab,
  reopenClosedUnpaidProcedure,
} from "@/domain/ops/closed-unpaid-reopen.service";

const schema = z.object({
  kind: z.enum(["procedure", "lab"]),
  id: z.string().min(1),
  target: z.enum(["AWAITING", "PAID"]),
});

@Controller()
export class CashierClosedUnpaidReopenController {
  @UseGuards(ClinicApiGuard)
  @Post("api/cashier/closed-unpaid/reopen")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      try {
        const denied = await requireClinicPermission(
          session,
          CLINIC_PERMISSION.API_REOPEN_CLOSED_UNPAID,
        );
        if (denied) return clinicBody(denied);
        const body = await schema.parseAsync(httpReq.body ?? {});
        const updated =
          body.kind === "lab"
            ? await reopenClosedUnpaidLab({
                id: body.id,
                target: body.target,
                userId: session!.sub,
              })
            : await reopenClosedUnpaidProcedure({
                id: body.id,
                target: body.target,
                userId: session!.sub,
              });
        return { data: updated };
      } catch (err) {
        if (err instanceof ClosedUnpaidReopenError) {
          throw new HttpException({ error: err.message, code: err.code }, err.httpStatus);
        }
        return handleRouteError(err);
      }
    });
  }
}
