import { expressKitHeaders } from "../../express-kit-headers";
import { Controller, HttpCode, Post, Req, UseGuards, HttpException } from "@nestjs/common";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import type { Request } from "express";
import { withClinicStaff, clinicBody } from "../../bridge";
import { z } from "zod";
import { jsonError, requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { assertEpisodeDataScope } from "@/lib/auth/clinic-data-scope";
import { PackageAssignError, packageAssignErrorBody } from "@/domain/sanatorium/package-assign.service";
import { commitPackageAssign } from "@/domain/sanatorium/package-assign-commit.service";
import { contraindicationOverrideFromSession } from "@/domain/sanatorium/contraindication-override";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { packageAssignAuditPayload } from "@/domain/sanatorium/package-assign-audit";

const lineSchema = z.object({
  procedureCode: z.string().min(1),
  qty: z.number().int().positive().max(40),
  note: z.string().max(2000).optional().nullable(),
  bodyPart: z.string().max(64).optional().nullable(),
  physioFields: z.record(z.unknown()).optional().nullable(),
  siteIds: z.array(z.string()).optional(),
  siteApplyMode: z.enum(["TURN", "TOGETHER"]).optional().nullable(),
  siteLaterality: z.record(z.enum(["LEFT", "RIGHT", "BOTH"]).nullable()).optional(),
  burnPoolCode: z.string().min(1).optional().nullable(),
  preferredPractitionerId: z.string().min(1).nullable().optional(),
});

const removalSchema = z.object({
  procedureCode: z.string().min(1),
  qty: z.number().int().positive().max(40),
  kind: z.enum(["procedure", "lab", "visit"]).optional(),
  orderIds: z.array(z.string().min(1)).max(40).optional(),
});

const commitSchema = z.object({
  lines: z.array(lineSchema).max(40).default([]),
  staffPrefs: z
    .array(
      z.object({
        procedureCode: z.string().min(1),
        practitionerId: z.string().min(1).nullable(),
      }),
    )
    .max(40)
    .optional(),
  adjust: z
    .array(
      z.object({
        procedureCode: z.string().min(1),
        assignBatchId: z.string().optional().nullable(),
        targetActiveQty: z.number().int().min(0).optional(),
        cancelAllActive: z.boolean().optional(),
        cancelOrderIds: z.array(z.string().min(1)).max(80).optional(),
      }),
    )
    .max(40)
    .optional(),
  extras: z
    .object({
      lines: z.array(lineSchema).max(40).default([]),
      removals: z.array(removalSchema).max(40).optional(),
    })
    .optional(),
  startOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startHour: z.number().int().min(0).max(23).optional(),
  startMinute: z.union([z.literal(0), z.literal(30)]).optional(),
  startHm: z.string().regex(/^\d{1,2}:(00|30)$/).optional(),
  bathLayout: z.enum(["continue", "fresh"]).optional(),
  contraindicationOverride: z.object({ reason: z.string().max(500) }).optional(),
});

@Controller()
export class SanatoriumEpisodesIdPackageAssignCommitController {
  @UseGuards(ClinicApiGuard)
  @Post("api/sanatorium/episodes/:id/package-assign/commit")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      try {
        if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
        const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_PROCEDURES_CONFIRM);
        if (denied) return clinicBody(denied);
        const { id } = httpReq.params;
        const scopeDenied = await assertEpisodeDataScope(session, id);
        if (scopeDenied) return clinicBody(scopeDenied);
        const body = commitSchema.parse(httpReq.body);
        const { contraindicationOverride: rawOverride, ...commitBody } = body;
        const result = await commitPackageAssign(
          id,
          {
            ...commitBody,
            contraindicationOverride: contraindicationOverrideFromSession(session, rawOverride),
          },
          session.sub,
        );
        await recordClinicAudit(
          { userId: session.sub, request: expressKitHeaders(httpReq) },
          "ClinicalEpisode",
          id,
          "package_assign",
          {
            source: "autoplan",
            ...packageAssignAuditPayload({
              startOn: body.startOn ?? null,
              startHour: body.startHour ?? result.rememberedHour ?? null,
              startMinute: body.startMinute ?? null,
              startHm: body.startHm ?? (result as { rememberedStartHm?: string }).rememberedStartHm ?? null,
              searchHour: result.searchHour ?? null,
              searchHm: (result as { searchStartHm?: string }).searchStartHm ?? null,
              lineCount: body.lines.length,
              placed: result.placed,
              cancelled: result.cancelled,
              misses: result.misses,
              unplaced: result.unplaced,
              unmoved: result.unmoved,
              placedLaterWarnings: (result as { placedLaterWarnings?: unknown }).placedLaterWarnings,
            }),
          },
        );
        return result;
      } catch (err) {
        if (err instanceof HttpException) throw err;
        if (err instanceof PackageAssignError) {
          return clinicBody(jsonError(err.message, err.status, packageAssignErrorBody(err)));
        }
        return clinicBody(handleRouteError(err));
      }
    });
  }
}
