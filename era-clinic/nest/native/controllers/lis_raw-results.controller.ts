import { Body, Controller, Get, HttpCode, Param, Patch, Post, Req, UseGuards, HttpException } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import { withClinicStaff, clinicBody } from "../../bridge";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import {
  applyManualBoardResults,
  closeRawResult,
  LabOrderNotFoundError,
  LabResultNotUpdatedError,
  listRawResults,
  reassignRawResult,
  restoreRawResult,
  storeRawResults,
} from "@/domain/lab/lab-raw-results.service";
import { prisma } from "@/lib/prisma";
import { resolveConflict } from "@/domain/lab/lab-distributor.service";
import { loadRawResultOutcomes } from "@/domain/lab/lab-closed-order";
import { lisRawResultMoveRequestSchema, lisRawResultUnmatchRequestSchema, lisRawResultsRequestSchema } from "@era/contracts";
import { mapRawResultsRequestToLines } from "@/domain/lab/lab-raw-results-mapper";
import {
  LabMoveError,
  recallAndMoveRawResult,
  releaseRawResultToUnmatched,
} from "@/domain/lab/lab-move-result.service";

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reassign"),
    patientRefId: z.string().optional(),
    labOrderIdHint: z.string().optional(),
  }),
  z.object({
    action: z.literal("resolveConflict"),
    choice: z.enum(["keep_existing", "take_raw"]),
    reason: z.string().trim().min(3).max(500).optional(),
  }),
  z.object({
    action: z.literal("close"),
    reason: z.string().min(1),
    comment: z.string().optional(),
  }),
  z.object({
    action: z.literal("restore"),
  }),
]);

@Controller()
export class LisRawResultsController {
  /** Staff session channel — machine HMAC path stays on lis_v1 `api/lis/v1/raw-results`. */
  @UseGuards(ClinicApiGuard)
  @Post("api/lis/raw-results")
  @HttpCode(200)
  async postRaw(@Req() httpReq: Request, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS_WRITE);
      if (denied) return clinicBody(denied);
      const parsed = lisRawResultsRequestSchema.parse(body ?? {});
      if (parsed.source === "MANUAL" && parsed.labOrderId) {
        if (!session.sub) {
          throw new HttpException({ error: "Authenticated user id required" }, 401);
        }
        try {
          return await applyManualBoardResults({
            organizationId: session.organizationId,
            labOrderId: parsed.labOrderId,
            editedByUserId: session.sub,
            idempotencyKey: parsed.idempotencyKey ?? null,
            lines: parsed.lines.map((line) => ({
              code: (line.analyteCode || line.deviceCode).trim(),
              value: line.valueRaw,
              unit: line.unitRaw,
            })),
          });
        } catch (err) {
          if (err instanceof LabOrderNotFoundError) {
            throw new HttpException({ error: err.message }, 404);
          }
          if (err instanceof LabResultNotUpdatedError) {
            throw new HttpException({ error: err.message, code: err.code }, 409);
          }
          throw err;
        }
      }
      const lines = mapRawResultsRequestToLines({
        organizationId: session.organizationId,
        body: parsed,
        enteredByUserId: session.sub,
      });
      // Instrument rows still enqueue + processDueDistributionJobs (sync distribute).
      const outcome = await storeRawResults(lines);
      // Additive per-result status (`orderClosed`) so the connector can stop resending closed orders.
      const results = await loadRawResultOutcomes(session.organizationId, outcome.ids);
      return { ...outcome, results };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/lis/raw-results/:id/move")
  @HttpCode(200)
  async moveRaw(
    @Req() httpReq: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_RESULTS_MATCH);
      if (denied) return clinicBody(denied);
      const parsed = lisRawResultMoveRequestSchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      try {
        return await recallAndMoveRawResult({
          organizationId: session.organizationId,
          rawResultId: id,
          patientRefCode: parsed.data.patientRefCode,
          labOrderId: parsed.data.labOrderId,
          reason: parsed.data.reason,
          actorUserId: session.userId ?? null,
          idempotencyKey: parsed.data.idempotencyKey,
        });
      } catch (err) {
        if (err instanceof LabMoveError) throw new HttpException({ error: err.code }, err.status);
        throw err;
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Post("api/lis/raw-results/:id/unmatch")
  @HttpCode(200)
  async unmatchRaw(
    @Req() httpReq: Request,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_RESULTS_MATCH);
      if (denied) return clinicBody(denied);
      const parsed = lisRawResultUnmatchRequestSchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      try {
        return await releaseRawResultToUnmatched({
          organizationId: session.organizationId,
          rawResultId: id,
          reason: parsed.data.reason,
          actorUserId: session.userId ?? null,
        });
      } catch (err) {
        if (err instanceof LabMoveError) throw new HttpException({ error: err.code }, err.status);
        throw err;
      }
    });
  }

  @UseGuards(ClinicApiGuard)
  @Get("api/lis/raw-results")
  @HttpCode(200)
  async list(@Req() httpReq: Request) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_UNMATCHED_OVERVIEW);
      if (denied) return clinicBody(denied);
      const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
      const state = url.searchParams.get("state") ?? undefined;
      const items = await listRawResults({
        organizationId: session.organizationId,
        state,
        limit: Number(url.searchParams.get("limit") ?? "100"),
      });
      const conflictIds = [
        ...new Set(items.map((row) => row.conflictLabResultId).filter((id): id is string => Boolean(id))),
      ];
      const conflictRows =
        conflictIds.length > 0
          ? await prisma.labResult.findMany({
              where: { id: { in: conflictIds } },
              select: { id: true, code: true, value: true, unit: true },
            })
          : [];
      const conflictById = new Map(conflictRows.map((row) => [row.id, row]));
      return {
        items: items.map((row) => ({
          ...row,
          conflictExisting: row.conflictLabResultId
            ? conflictById.get(row.conflictLabResultId) ?? null
            : null,
        })),
      };
    });
  }

  @UseGuards(ClinicApiGuard)
  @Patch("api/lis/raw-results/:id")
  @HttpCode(200)
  async patch(@Req() httpReq: Request, @Param("id") id: string, @Body() body: unknown) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      const denied = await requireClinicPermission(session, CLINIC_PERMISSION.LIS_RESULTS_MATCH);
      if (denied) return clinicBody(denied);
      const parsed = patchSchema.safeParse(body ?? {});
      if (!parsed.success) throw new HttpException({ error: "Invalid body" }, 400);
      if (parsed.data.action === "reassign") {
        await reassignRawResult(
          id,
          session.organizationId,
          {
            patientRefId: parsed.data.patientRefId,
            labOrderIdHint: parsed.data.labOrderIdHint,
          },
          session.userId ?? null,
        );
        return { ok: true };
      }
      if (parsed.data.action === "resolveConflict") {
        try {
          await resolveConflict(
            id,
            session.organizationId,
            parsed.data.choice,
            session.userId ?? null,
            parsed.data.reason ?? null,
          );
        } catch (err) {
          if (err instanceof Error && err.message.includes("reason required")) {
            throw new HttpException({ error: err.message }, 400);
          }
          throw err;
        }
        return { ok: true };
      }
      if (parsed.data.action === "restore") {
        await restoreRawResult(id, session.organizationId, session.userId ?? null);
        return { ok: true };
      }
      await closeRawResult(
        id,
        session.organizationId,
        parsed.data.reason,
        session.userId ?? null,
        parsed.data.comment,
      );
      return { ok: true };
    });
  }
}
