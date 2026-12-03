import { Controller, HttpCode, Post, Req, Res, UseGuards, HttpException } from "@nestjs/common";
import { ClinicApiGuard, readClinicSession } from "../clinic-api.guard";
import type { Request } from "express";
import {
  withClinicStaff,
  clinicBody,
} from "../../bridge";
import { z } from "zod";
import { requireClinicPermission } from "@/lib/api-utils";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { assertLabOrderDataScope } from "@/lib/auth/clinic-data-scope";
import {
  findLabOrderById,
  findLabResultsIdempotencyRecord,
  LIS_RESULTS_WRITTEN_ACTION,
  writeLabResultsForOrder,
} from "@/domain/lab/lab-order-write.service";
import { recordClinicAudit } from "@/lib/satellite-audit";
import { labResultsDenied, labResultsPreservePublication } from "@/lib/lab-order-status-gates";
import { ingestDeviceLines } from "@/domain/lis/lis-device-results.service";
import { lisResultLineSchema } from "@era/contracts";

const extraLineSchema = lisResultLineSchema;

const bodySchema = z.object({
  lines: z
    .array(
      z.object({
        code: z.string(),
        value: z.string(),
        unit: z.string().optional(),
        refMin: z.string().optional(),
        refMax: z.string().optional(),
        normTextEn: z.string().optional(),
        normTextRu: z.string().optional(),
        normTextAz: z.string().optional(),
        boundKind: z
          .enum(["INTERVAL", "UPPER_ONLY", "LOWER_ONLY", "QUALITATIVE", "ZONES"])
          .optional(),
        flag: z.enum(["NORMAL", "HIGH", "LOW", "CRITICAL"]).optional(),
      }),
    )
    .min(1),
  /** Optional LIS staff-channel provenance (ERA Lab Connector). Old clients omit it. */
  source: z
    .object({
      kind: z.literal("LIS"),
      deviceName: z.string().max(120).optional(),
      packetSha256: z.string().max(128).optional(),
    })
    .optional(),
  /** Optional replay guard: a repeated key on the same order is a no-op. */
  idempotencyKey: z.string().min(8).max(128).optional(),
  /** Additional device lines stored to lab storage (LIS staff channel). */
  extraLines: z.array(extraLineSchema).optional(),
  deviceMeta: z
    .object({
      deviceId: z.string().min(1),
      deviceName: z.string().max(120).optional(),
      idempotencyKey: z.string().min(16).max(128).optional(),
      packetSha256: z.string().max(128).optional(),
      receivedAt: z.string().optional(),
    })
    .optional(),
});

@Controller()
export class LabOrdersIdResultsController {

  @UseGuards(ClinicApiGuard)
  @Post("api/lab-orders/:id/results")
  @HttpCode(200)
  async post_0(
    @Req() httpReq: Request,
  ) {
    const session = readClinicSession(httpReq);
    return withClinicStaff(httpReq, session, async () => {
      if (!session) throw new HttpException({ error: "Unauthorized" }, 401);
    const denied = await requireClinicPermission(session, CLINIC_PERMISSION.API_LAB_ORDERS_WRITE);
    if (denied) return clinicBody(denied);

    const { id } = httpReq.params;
    const scopeDenied = await assertLabOrderDataScope(session, id);
    if (scopeDenied) return clinicBody(scopeDenied);
    const body = bodySchema.parse(httpReq.body);
    const order = await findLabOrderById(id);
    if (!order) throw new HttpException({ error: "Lab order not found" }, 404);
    const { labAwaitingPaymentDenied } = await import("@/domain/lab/lab-order-pay-gate");
    const unpaid = labAwaitingPaymentDenied(order);
    if (unpaid) throw new HttpException({ error: unpaid.message, ...{ code: unpaid.code } }, unpaid.status);
    const statusDenied = labResultsDenied(order.status);
    if (statusDenied) {
      throw new HttpException({ error: statusDenied }, 400);
    }

    if (body.idempotencyKey) {
      const prior = await findLabResultsIdempotencyRecord(id, body.idempotencyKey);
      if (prior) {
        // Replay: no write, return current state with the originally recorded outcome.
        return {
          ...order,
          hasCritical: false,
          resultLines: [],
          savedCodes: prior.savedCodes,
          skippedCodes: prior.skippedCodes,
          idempotentReplay: true,
        };
      }
    }

    const isLis = body.source?.kind === "LIS";
    const result = await writeLabResultsForOrder(id, body.lines, {
      preservePublication: labResultsPreservePublication(order.status),
      enteredByUserId: session.userId ?? null,
      ...(isLis ? { entrySource: "LIS" as const, strictAnalyteMatch: true } : {}),
    });
    if (!result) throw new HttpException({ error: "Lab order not found" }, 404);

    let storageOutcome: Awaited<ReturnType<typeof ingestDeviceLines>> | null = null;
    if (isLis && body.extraLines?.length && body.deviceMeta?.deviceId) {
      const idem =
        body.deviceMeta.idempotencyKey ??
        (body.idempotencyKey ? `${body.idempotencyKey}-storage` : undefined);
      if (idem && idem.length >= 16) {
        storageOutcome = await ingestDeviceLines({
          organizationId: session.organizationId,
          body: {
            idempotencyKey: idem,
            deviceId: body.deviceMeta.deviceId,
            receivedAt: body.deviceMeta.receivedAt ?? new Date().toISOString(),
            lines: body.extraLines,
            kind: "patient",
            rules: [],
            deviceAlarms: [],
          },
          labOrderId: null,
          patientRefId: order.patientRefId,
          visitId: order.visitId,
          clinicalEpisodeId: order.clinicalEpisodeId,
          sourceLabOrderId: id,
          approvalUserId: session.userId ?? null,
          deviceName: body.deviceMeta.deviceName ?? body.source?.deviceName ?? null,
          matchMethod: "MANUAL",
        });
      }
    }

    if (body.idempotencyKey || isLis) {
      await recordClinicAudit(
        { userId: session.userId ?? null },
        "LabOrder",
        id,
        LIS_RESULTS_WRITTEN_ACTION,
        {
          idempotencyKey: body.idempotencyKey ?? null,
          source: body.source ?? null,
          savedCodes: result.savedCodes,
          skippedCodes: result.skippedCodes,
          storageStoredCodes: storageOutcome?.storedCodes ?? null,
          storageUnrecognizedCodes: storageOutcome?.unrecognizedCodes ?? null,
        },
      );
    }

    return {
      ...result.order,
      hasCritical: result.hasCritical,
      resultLines: result.enrichedLines,
      savedCodes: result.savedCodes,
      skippedCodes: result.skippedCodes,
      ...(storageOutcome
        ? {
            storedCodes: storageOutcome.storedCodes,
            unrecognizedCodes: storageOutcome.unrecognizedCodes,
          }
        : {}),
    };
  
        });
  }
}
