import {
  applyAssignLineGuards,
  AssignLineGuardError,
  type GuardedAssignLine,
} from "@/domain/sanatorium/assign-line-guard";
import { Prisma } from "@prisma/client";
import type { ContraindicationOverride } from "@/domain/sanatorium/contraindication-override";
import {
  assertParamChangeReason,
  isEditableSession,
  keptOldReason,
  type SessionRegimeSnapshot,
} from "@/domain/sanatorium/session-param-change";
import { prisma } from "@/lib/prisma";
import { bakuDateKey, todayBakuYmd } from "@/lib/baku-day";
import { recordClinicAudit } from "@/lib/satellite-audit";

export class SessionParamError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status = 400,
    readonly procedureCode?: string,
    readonly procedureName?: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = "SessionParamError";
  }
}

export type SessionParamEdit = {
  orderId: string;
  scope: "this" | "fromDay";
  regime: {
    siteIds?: string[];
    siteApplyMode?: "TURN" | "TOGETHER" | null;
    siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null>;
    physioFields?: Record<string, unknown> | null;
    note?: string | null;
  };
  reason: string;
  actorUserId: string;
  contraindicationOverride?: ContraindicationOverride | null;
  now?: Date;
};

type OrderRow = {
  id: string;
  organizationId: string;
  clinicalEpisodeId: string | null;
  procedureCode: string;
  procedureName: string;
  status: string;
  scheduledAt: Date;
  checkedInAt: Date | null;
  completedAt: Date | null;
  inPackage: boolean;
  bodyPart: string | null;
  siteApplyMode: string | null;
  physioFields: unknown;
  note: string | null;
  resourceId: string | null;
  sites: Array<{ siteId: string; sortOrder: number }>;
};

/**
 * Edits parameters on future unstarted sessions and leaves the clock and cabin.
 * Does not create PatientContraindication rows.
 */
export async function changeSessionParams(
  episodeId: string,
  input: SessionParamEdit,
): Promise<{
  changed: Array<{ orderId: string; before: SessionRegimeSnapshot; after: SessionRegimeSnapshot }>;
  keptOld: Array<{ orderId: string; ymd: string; reason: "rotation_body_part" | "series_rhythm" }>;
}> {
  const reason = assertParamChangeReason(input.reason);
  const todayYmd = todayBakuYmd(input.now ?? new Date());
  const anchor = await prisma.procedureOrder.findFirst({
    where: { id: input.orderId, clinicalEpisodeId: episodeId },
    include: { sites: { orderBy: { sortOrder: "asc" } } },
  });
  if (!anchor) {
    throw new SessionParamError("Session not found", "SESSION_NOT_FOUND", 404);
  }
  const row = anchor as OrderRow;
  const anchorYmd = bakuDateKey(row.scheduledAt);
  if (
    !isEditableSession({
      status: row.status,
      ymd: anchorYmd,
      todayYmd,
      checkedInAt: row.checkedInAt,
      completedAt: row.completedAt,
    })
  ) {
    throw new SessionParamError("Session cannot be edited", "SESSION_NOT_EDITABLE", 409, row.procedureCode, row.procedureName);
  }

  const pool = (await prisma.procedureOrder.findMany({
    where: {
      clinicalEpisodeId: episodeId,
      procedureCode: row.procedureCode,
      status: { in: ["PROPOSED", "SCHEDULED"] },
    },
    include: { sites: { orderBy: { sortOrder: "asc" } } },
  })) as OrderRow[];

  const targets = pool.filter((order) => {
    const ymd = bakuDateKey(order.scheduledAt);
    if (
      !isEditableSession({
        status: order.status,
        ymd,
        todayYmd,
        checkedInAt: order.checkedInAt,
        completedAt: order.completedAt,
      })
    ) {
      return false;
    }
    if (input.scope === "this") return order.id === row.id;
    return ymd >= anchorYmd;
  });

  const types = await prisma.procedureType.findMany({
    where: { code: { in: [...new Set(pool.map((order) => order.procedureCode))] } },
    select: { code: true, blockCategory: true },
  });
  const categoryByCode = new Map(types.map((type) => [type.code, type.blockCategory]));

  const changed: Array<{ orderId: string; before: SessionRegimeSnapshot; after: SessionRegimeSnapshot }> = [];
  const keptOld: Array<{ orderId: string; ymd: string; reason: "rotation_body_part" | "series_rhythm" }> = [];

  for (const order of targets) {
    const before = snapshotOf(order);
    const line: GuardedAssignLine = {
      procedureCode: order.procedureCode,
      qty: 1,
      siteIds: input.regime.siteIds ?? before.siteIds,
      siteApplyMode: input.regime.siteApplyMode,
      siteLaterality: input.regime.siteLaterality,
      physioFields: input.regime.physioFields ?? before.physioFields,
    };
    try {
      await applyAssignLineGuards(episodeId, [line], input.contraindicationOverride);
    } catch (err) {
      if (err instanceof AssignLineGuardError) {
        const field =
          err.code === "PHYSIO_FIELDS"
            ? err.message.replace(/^Unknown physio field:\s*/i, "")
            : err.code;
        throw new SessionParamError(
          err.message,
          err.code,
          err.status,
          order.procedureCode,
          order.procedureName,
          field,
        );
      }
      throw err;
    }
    const after: SessionRegimeSnapshot = {
      bodyPart: line.bodyPart ?? null,
      siteApplyMode: line.siteApplyMode ?? null,
      siteIds: line.siteIds ?? [],
      physioFields: (line.physioFields as Record<string, unknown> | null) ?? null,
      note: input.regime.note === undefined ? before.note : input.regime.note,
    };
    const ymd = bakuDateKey(order.scheduledAt);
    const hold = keptOldReason({
      ymd,
      procedureCode: order.procedureCode,
      blockCategory: categoryByCode.get(order.procedureCode) ?? null,
      previous: before,
      next: after,
      neighbors: pool
        .filter((other) => other.id !== order.id)
        .map((other) => ({
          ymd: bakuDateKey(other.scheduledAt),
          procedureCode: other.procedureCode,
          bodyPart: other.bodyPart,
          blockCategory: categoryByCode.get(other.procedureCode) ?? null,
        })),
    });
    if (hold) {
      keptOld.push({ orderId: order.id, ymd, reason: hold });
      continue;
    }
    await prisma.$transaction(async (tx) => {
      await tx.procedureOrder.update({
        where: { id: order.id },
        data: {
          bodyPart: after.bodyPart,
          siteApplyMode: after.siteApplyMode as "TURN" | "TOGETHER" | null,
          physioFields:
            after.physioFields === null ? Prisma.JsonNull : (after.physioFields as Prisma.InputJsonValue),
          note: after.note,
        },
      });
      await tx.procedureOrderSite.deleteMany({ where: { procedureOrderId: order.id } });
      if (after.siteIds.length > 0) {
        await tx.procedureOrderSite.createMany({
          data: after.siteIds.map((siteId, sortOrder) => ({
            organizationId: order.organizationId,
            procedureOrderId: order.id,
            siteId,
            sortOrder,
            laterality: input.regime.siteLaterality?.[siteId] ?? null,
          })),
        });
      }
    });
    await recordClinicAudit(
      { userId: input.actorUserId },
      "ProcedureOrder",
      order.id,
      "PROCEDURE_SESSION_PARAMS_CHANGED",
      {
        orderId: order.id,
        episodeId,
        scope: input.scope,
        before,
        after,
        reason,
        inPackage: order.inPackage,
      },
    );
    changed.push({ orderId: order.id, before, after });
  }

  return { changed, keptOld };
}

function snapshotOf(order: OrderRow): SessionRegimeSnapshot {
  const fields =
    order.physioFields && typeof order.physioFields === "object" && !Array.isArray(order.physioFields)
      ? (order.physioFields as Record<string, unknown>)
      : null;
  return {
    bodyPart: order.bodyPart,
    siteApplyMode: order.siteApplyMode,
    siteIds: order.sites.map((site) => site.siteId),
    physioFields: fields,
    note: order.note,
  };
}
