import { Body, Controller, HttpCode, Param, Post, Req, UseGuards, HttpException } from "@nestjs/common";
import type { Request } from "express";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff, clinicBody } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import {
  lisPanelCorrectRequestSchema,
  lisPanelSendRequestSchema,
  lisPanelSendResponseSchema,
} from "@era/contracts";
import { sendLabPanelsForPatient } from "@/domain/lab/lab-send-panel.service";
import { correctLabResultForPatient } from "@/domain/lab/lab-correct-result.service";

@Controller()
export class LisPatientsRefSendController {
  @UseGuards(ClinicApiGuard)
  @Post("api/lis/patients/:ref/send")
  @HttpCode(200)
  async sendPanels(@Req() httpReq: Request, @Param("ref") ref: string, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const deniedMatch = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_RESULTS_MATCH);
      const deniedWrite = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS_WRITE);
      if (deniedMatch && deniedWrite) return clinicBody(deniedMatch);
      const parsed = lisPanelSendRequestSchema.parse(body ?? {});
      try {
        const result = await sendLabPanelsForPatient({
          organizationId: session.organizationId,
          ref,
          body: parsed,
          actorUserId: session.userId ?? null,
        });
        return lisPanelSendResponseSchema.parse(result);
      } catch (err) {
        if (err instanceof HttpException) throw err;
        const status = (err as { status?: number }).status ?? 400;
        const code = (err as { code?: string }).code;
        const missing = (err as { missing?: string[] }).missing;
        throw new HttpException(
          {
            error: err instanceof Error ? err.message : String(err),
            ...(code ? { code } : {}),
            ...(missing ? { missing } : {}),
          },
          status,
        );
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/lis/patients/:ref/correct")
  @HttpCode(200)
  async correctResult(@Req() httpReq: Request, @Param("ref") ref: string, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_RESULTS_MATCH);
      if (denied) return clinicBody(denied);
      const parsed = lisPanelCorrectRequestSchema.safeParse(body ?? {});
      if (!parsed.success) {
        throw new HttpException({ error: "Invalid body" }, 400);
      }
      if (!session.userId) throw new HttpException({ error: "Unauthorized" }, 401);
      try {
        return await correctLabResultForPatient({
          organizationId: session.organizationId,
          ref,
          body: parsed.data,
          actorUserId: session.userId,
        });
      } catch (err) {
        if (err instanceof HttpException) throw err;
        throw new HttpException({ error: err instanceof Error ? err.message : String(err) }, 400);
      }
    });
  }
}