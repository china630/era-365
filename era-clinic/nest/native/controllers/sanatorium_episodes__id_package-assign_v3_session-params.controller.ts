import { Controller, HttpCode, Post, Req, UseGuards, HttpException } from "@nestjs/common";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import type { Request } from "express";
import { withClinicStaff, clinicBody } from "../../bridge";
import { z } from "zod";
import { assertEpisodeDataScope } from "@/lib/auth/clinic-data-scope";
import { AssignLineGuardError } from "@/domain/sanatorium/assign-line-guard";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { contraindicationOverrideFromSession } from "@/domain/sanatorium/contraindication-override";
import {
  changeSessionParams,
  SessionParamError,
} from "@/domain/sanatorium/session-param-change.service";

const schema = z.object({
  orderId: z.string().min(1),
  scope: z.enum(["this", "fromDay"]),
  reason: z.string().min(1).max(500),
  regime: z.object({
    siteIds: z.array(z.string()).optional(),
    siteApplyMode: z.enum(["TURN", "TOGETHER"]).nullable().optional(),
    siteLaterality: z.record(z.enum(["LEFT", "RIGHT", "BOTH"]).nullable()).optional(),
    physioFields: z.record(z.unknown()).nullable().optional(),
    note: z.string().max(2000).nullable().optional(),
  }),
  contraindicationOverride: z.object({ reason: z.string().min(1).max(500) }).optional(),
});

@Controller()
export class SanatoriumEpisodesIdPackageAssignV3SessionParamsController {
  @UseGuards(ClinicApiGuard)
  @Post("api/sanatorium/episodes/:id/package-assign/v3/session-params")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_PROCEDURES_CONFIRM);
      if (denied) return clinicBody(denied);
      const { id } = httpReq.params;
      const scopeDenied = await assertEpisodeDataScope(session, id);
      if (scopeDenied) return clinicBody(scopeDenied);
      const body = schema.parse(httpReq.body);
      try {
        return await changeSessionParams(id, {
          orderId: body.orderId,
          scope: body.scope,
          reason: body.reason,
          regime: body.regime,
          actorUserId: session.sub,
          contraindicationOverride: contraindicationOverrideFromSession(
            session,
            body.contraindicationOverride,
          ),
        });
      } catch (err) {
        if (err instanceof SessionParamError || err instanceof AssignLineGuardError) {
          throw new HttpException(
            {
              error: err.message,
              code: err.code,
              procedureCode: err instanceof SessionParamError ? err.procedureCode : undefined,
              procedureName: err instanceof SessionParamError ? err.procedureName : undefined,
              field: err instanceof SessionParamError ? err.field : err.code,
            },
            err.status,
          );
        }
        const coded = err as { code?: string; status?: number; message?: string };
        if (coded.code === "PARAMS_CHANGE_REASON_REQUIRED") {
          throw new HttpException({ error: coded.message, code: coded.code }, coded.status ?? 400);
        }
        throw err;
      }
    });
  }
}
