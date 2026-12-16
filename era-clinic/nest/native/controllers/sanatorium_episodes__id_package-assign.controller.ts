import { expressKitHeaders } from "../../express-kit-headers";
import { Controller, Get, HttpCode, Post, Req, UseGuards, HttpException } from "@nestjs/common";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import type { Request } from "express";
import {
  withClinicStaff,
  clinicBody,
  clinicRoute,
} from "../../bridge";
import { z } from "zod";
import { jsonError, requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { assertEpisodeDataScope } from "@/lib/auth/clinic-data-scope";
import { PackageAssignError, getPackageAssignSnapshot, placeProposedOnCheckoutMorning, releaseUnseatedPackageOrders } from "@/domain/sanatorium/package-assign.service";
import { commitPackageAssign } from "@/domain/sanatorium/package-assign-commit.service";
import { contraindicationOverrideFromSession } from "@/domain/sanatorium/contraindication-override";
import { readUiLocale } from "@/lib/request-locale";
import { recordClinicAudit } from "@/lib/satellite-audit";


const lineSchema = z.object({
  procedureCode: z.string().min(1),
  qty: z.number().int().positive().max(40),
  note: z.string().max(2000).optional().nullable(),
  bodyPart: z.string().max(64).optional().nullable(),
  physioFields: z.record(z.unknown()).optional().nullable(),
  siteIds: z.array(z.string()).optional(),
  siteApplyMode: z.enum(["TURN", "TOGETHER"]).optional().nullable(),
  siteLaterality: z
    .record(z.enum(["LEFT", "RIGHT", "BOTH"]).nullable())
    .optional(),
  /** Burn PHYSIO_POOL / PARAFFIN_POOL balance; procedureCode stays the real SKU. */
  burnPoolCode: z.string().min(1).optional().nullable(),
  preferredPractitionerId: z.string().min(1).nullable().optional(),
});

const staffPrefSchema = z.object({
  procedureCode: z.string().min(1),
  practitionerId: z.string().min(1).nullable(),
});

const assignSchema = z
  .object({
    lines: z.array(lineSchema).default([]),
    staffPrefs: z.array(staffPrefSchema).optional(),
    checkoutMorning: z.boolean().optional(),
    releaseUnseated: z.boolean().optional(),
    startOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    startHour: z.number().int().min(0).max(23).optional(),
    bathLayout: z.enum(["continue", "fresh"]).optional(),
    contraindicationOverride: z.object({ reason: z.string().max(500) }).optional(),
  })
  .refine(
    (body) =>
      body.checkoutMorning === true ||
      body.releaseUnseated === true ||
      body.lines.length > 0 ||
      (body.staffPrefs?.length ?? 0) > 0,
    { message: "lines required" },
  );

function mapAssignError(err: unknown) {
  if (err instanceof PackageAssignError) {
    return jsonError(err.message, err.status, {
      code: err.code,
      misses: err.misses,
      ...(err.contraindications.length > 0 ? { contraindications: err.contraindications } : {}),
    });
  }
  return null;
}

function assignLineCodes(body: unknown): Array<{ procedureCode: string; qty: number | null }> {
  if (!body || typeof body !== "object" || !("lines" in body)) return [];
  const lines = (body as { lines?: unknown }).lines;
  if (!Array.isArray(lines)) return [];
  const out: Array<{ procedureCode: string; qty: number | null }> = [];
  for (const row of lines) {
    if (!row || typeof row !== "object" || !("procedureCode" in row)) continue;
    const procedureCode = (row as { procedureCode?: unknown }).procedureCode;
    if (typeof procedureCode !== "string" || !procedureCode) continue;
    const qty = (row as { qty?: unknown }).qty;
    out.push({ procedureCode, qty: typeof qty === "number" ? qty : null });
  }
  return out;
}

function safeAssignReason(err: unknown, code: string): string {
  const message = err instanceof Error ? err.message : "Package seating failed";
  if (message.length > 180 || /prisma|invocation/i.test(message)) return code;
  return message;
}

@Controller()
export class SanatoriumEpisodesIdPackageAssignController {

  @UseGuards(ClinicApiGuard)
  @Get("api/sanatorium/episodes/:id/package-assign")
  @HttpCode(200)
  async get_0(
    @Req() httpReq: Request,
  ) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      try {
    if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
    const denied = await requireClinicPermission(
      session,
      CLINIC_PERMISSION.API_SANATORIUM_EPISODES_READ,
    );
    if (denied) return clinicBody(denied);
    const { id } = httpReq.params;
    const scopeDenied = await assertEpisodeDataScope(session, id);
    if (scopeDenied) return clinicBody(scopeDenied);
    const locale = await readUiLocale(clinicRoute(httpReq));
    const snap = await getPackageAssignSnapshot(id, locale);
    return snap;
  } catch (err) {
    if (err instanceof HttpException) throw err;
    const mapped = mapAssignError(err);
    if (mapped) return mapped;
    return clinicBody(handleRouteError(err));
  }

        });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/sanatorium/episodes/:id/package-assign")
  @HttpCode(200)
  async post_1(
    @Req() httpReq: Request,
  ) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      try {
    if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
    const denied = await requireClinicPermission(
      session,
      CLINIC_PERMISSION.API_PROCEDURES_CONFIRM,
    );
    if (denied) return clinicBody(denied);
    const { id } = httpReq.params;
    const scopeDenied = await assertEpisodeDataScope(session, id);
    if (scopeDenied) return clinicBody(scopeDenied);
    const body = assignSchema.parse(httpReq.body);
    if (body.releaseUnseated && body.lines.length === 0) {
      const released = await releaseUnseatedPackageOrders(id);
      return { released };
    }
    if (body.checkoutMorning && body.lines.length === 0) {
      const seated = await placeProposedOnCheckoutMorning(id, session.sub);
      await releaseUnseatedPackageOrders(id);
      return seated;
    }
    const committed = await commitPackageAssign(
      id,
      {
        lines: body.lines,
        staffPrefs: body.staffPrefs,
        startOn: body.startOn,
        startHour: body.startHour,
        bathLayout: body.bathLayout,
        contraindicationOverride: contraindicationOverrideFromSession(
          session,
          body.contraindicationOverride,
        ),
      },
      session.sub,
    );
    const result = {
      placed: committed.placed,
      softWarn: committed.softWarn,
      orderIds: committed.orderIds,
      misses: committed.misses,
      rememberedHour: committed.rememberedHour,
      searchHour: committed.searchHour,
      ...(committed.seatMisses && committed.seatMisses.length > 0
        ? { seatMisses: committed.seatMisses }
        : {}),
      ...(committed.unplaced.length > 0 ? { unplaced: committed.unplaced } : {}),
      ...(committed.unmoved.length > 0 ? { unmoved: committed.unmoved } : {}),
    };
    if (body.lines.length > 0 || (body.staffPrefs?.length ?? 0) > 0) {
      await recordClinicAudit(
        { userId: session.sub, request: expressKitHeaders(httpReq) },
        "ClinicalEpisode",
        id,
        "package_assign",
        {
          source: "autoplan",
          startOn: body.startOn ?? null,
          startHour: body.startHour ?? result.rememberedHour ?? null,
          searchHour: result.searchHour ?? null,
          lineCount: body.lines.length,
          placed: result.placed,
          missCount: result.misses?.length ?? 0,
          staffPrefCount: body.staffPrefs?.length ?? 0,
          /** Full miss list (code / day / reason) — seatMisses alone is bath-only and incomplete. */
          misses: (result.misses ?? []).map((row) => ({
            ymd: row.ymd ?? "",
            procedureCode: row.procedureCode,
            procedureName: row.procedureName,
            reason: row.reason,
            ...(row.staffName ? { staffName: row.staffName } : {}),
            ...(row.hitAttemptCap ? { hitAttemptCap: true } : {}),
          })),
          seatMisses: result.seatMisses ?? [],
          unplaced: ("unplaced" in result && Array.isArray(result.unplaced) ? result.unplaced : []).map((row) => ({
            procedureCode: row.procedureCode,
            qty: row.qty,
            reason: row.reason,
          })),
        },
      );
    }
    return result;
  } catch (err) {
    if (err instanceof HttpException) throw err;
    const mapped = mapAssignError(err);
    const code =
      err instanceof PackageAssignError
        ? err.code
        : "PLACE_FAILED";
    const reason = safeAssignReason(err, code);
    const lines = assignLineCodes(httpReq.body);
    const { id } = httpReq.params;
    console.error("[clinic] package_assign_failed", {
      episodeId: id,
      code,
      reason,
      lines,
    });
    try {
      if (session) {
        await recordClinicAudit(
          { userId: session.sub, request: expressKitHeaders(httpReq) },
          "ClinicalEpisode",
          id,
          "package_assign_failed",
          { source: "autoplan", code, reason, lines },
        );
      }
    } catch {
      /* the seating error is the response; audit must not replace it */
    }
    if (mapped) return clinicBody(mapped);
    return clinicBody(handleRouteError(err));
  }

        });
  }
}
