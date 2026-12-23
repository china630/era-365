import { Controller, HttpCode, Post, Req, UseGuards, HttpException } from "@nestjs/common";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import type { Request } from "express";
import { withClinicStaff, clinicBody, clinicRoute } from "../../bridge";
import { z } from "zod";
import { packageAssignV3RequestSchema } from "@/domain/sanatorium/package-assign-v3-request.schema";
import { assertEpisodeDataScope } from "@/lib/auth/clinic-data-scope";
import { readUiLocale } from "@/lib/request-locale";
import {
  commitPackageAssignV3,
  PackageAssignV3Error,
  previewPackageAssignV3,
  rescheduleOptionsV3,
} from "@/domain/sanatorium/package-assign-v3.service";
import { assertParamChangeReason } from "@/domain/sanatorium/session-param-change";
import { cancelPaidExtraWithFolioReverse } from "@/domain/sanatorium/extras-assign.service";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { requireClinicPermission } from "@/lib/api-utils";
import type { V3Request } from "@/domain/sanatorium/package-assign-v3-plan";

const schema = packageAssignV3RequestSchema;

async function gate(
  httpReq: Request,
  permission: (typeof CLINIC_PERMISSION)[keyof typeof CLINIC_PERMISSION],
) {
  const session = readClinicSession(httpReq);
  if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
  const denied = await requireClinicPermission(session, permission);
  if (denied) return { session, id: httpReq.params.id, scopeDenied: denied };
  const { id } = httpReq.params;
  const scopeDenied = await assertEpisodeDataScope(session, id);
  return { session, id, scopeDenied };
}

@Controller()
export class SanatoriumEpisodesIdPackageAssignV3Controller {
  @UseGuards(ClinicApiGuard)
  @Post("api/sanatorium/episodes/:id/package-assign/v3/preview")
  @HttpCode(200)
  async preview(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const gated = await gate(httpReq, CLINIC_PERMISSION.API_SANATORIUM_EPISODES_READ);
      if (gated.scopeDenied) return clinicBody(gated.scopeDenied);
      const body = schema.parse(httpReq.body) as V3Request;
      const locale = await readUiLocale(clinicRoute(httpReq));
      try {
        return await previewPackageAssignV3(gated.id, body, new Date(), locale);
      } catch (err) {
        if (err instanceof PackageAssignV3Error) {
          throw new HttpException({ error: err.message, code: err.code, board: err.board }, err.status);
        }
        throw err;
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/sanatorium/episodes/:id/package-assign/v3/commit")
  @HttpCode(200)
  async commit(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const gated = await gate(httpReq, CLINIC_PERMISSION.API_PROCEDURES_CONFIRM);
      if (gated.scopeDenied) return clinicBody(gated.scopeDenied);
      const body = schema.parse(httpReq.body) as V3Request;
      const locale = await readUiLocale(clinicRoute(httpReq));
      try {
        return await commitPackageAssignV3(gated.id, body, gated.session.sub, new Date(), locale);
      } catch (err) {
        if (err instanceof PackageAssignV3Error) {
          throw new HttpException({ error: err.message, code: err.code, board: err.board }, err.status);
        }
        throw err;
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/sanatorium/episodes/:id/package-assign/v3/reschedule-options")
  @HttpCode(200)
  async options(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const gated = await gate(httpReq, CLINIC_PERMISSION.API_SANATORIUM_EPISODES_READ);
      if (gated.scopeDenied) return clinicBody(gated.scopeDenied);
      const body = z.object({ orderId: z.string().min(1) }).parse(httpReq.body);
      const locale = await readUiLocale(clinicRoute(httpReq));
      try {
        return await rescheduleOptionsV3(gated.id, body.orderId, new Date(), locale);
      } catch (err) {
        if (err instanceof PackageAssignV3Error) {
          throw new HttpException({ error: err.message, code: err.code }, err.status);
        }
        throw err;
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/sanatorium/episodes/:id/package-assign/v3/storno")
  @HttpCode(200)
  async storno(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const gated = await gate(httpReq, CLINIC_PERMISSION.API_PROCEDURES_ISSUE_TICKET_WRITE);
      if (gated.scopeDenied) return clinicBody(gated.scopeDenied);
      const denied = await requireClinicPermission(gated.session, CLINIC_PERMISSION.API_PROCEDURES_ISSUE_TICKET_WRITE);
      if (denied) return clinicBody(denied);
      const body = z.object({ orderId: z.string().min(1), reason: z.string() }).parse(httpReq.body);
      let reason: string;
      try {
        reason = assertParamChangeReason(body.reason);
      } catch (err) {
        const coded = err as { code?: string; status?: number; message?: string };
        throw new HttpException({ error: coded.message ?? "Reason required", code: coded.code }, coded.status ?? 400);
      }
      const reversed = await cancelPaidExtraWithFolioReverse(body.orderId, gated.session.sub);
      await recordClinicAudit({ userId: gated.session.sub }, "ProcedureOrder", body.orderId, "PROCEDURE_PAID_STORNO", {
        episodeId: gated.id,
        reason,
        actionSource: "click",
      });
      return { ok: true, ...reversed };
    });
  }
}
