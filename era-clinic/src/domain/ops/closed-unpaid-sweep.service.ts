import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { bakuDayBounds, todayBakuYmd } from "@/lib/baku-day";
import { recordClinicAudit } from "@/lib/satellite-audit";
import {
  LAB_CLOSABLE_STATUSES,
  PROCEDURE_CLOSABLE_STATUSES,
  shouldAutoCloseLab,
  shouldAutoCloseProcedure,
  type LabCloseRow,
} from "@/domain/ops/closed-unpaid";

const BATCH = 200;
const MAX_BATCHES = 20;

export type ClosedUnpaidSweepResult = {
  dryRun: boolean;
  ymd: string;
  procedures: number;
  labs: number;
  diagnostics: number;
};

type LabHit = LabCloseRow & {
  id: string;
  diagnostic: boolean;
};

async function auditClose(
  entityType: "ProcedureOrder" | "LabOrder",
  id: string,
  beforeStatus: string,
  via = "closed_unpaid_night",
): Promise<void> {
  await recordClinicAudit({ userId: "system:cron" }, entityType, id, "CLOSED_UNPAID", {
    before: { status: beforeStatus },
    after: { status: "CLOSED_UNPAID", reason: "closed_unpaid_night", via },
  });
}

/**
 * Checkout closes unpaid lab and imaging extras the night sweep left open
 * because the episode was still OPEN. No episode scope is a no-op.
 */
export async function closeCheckoutUnpaidLabs(where: Prisma.LabOrderWhereInput): Promise<number> {
  const scoped = where.clinicalEpisodeId != null || where.reservationId != null || where.OR != null;
  if (!scoped) return 0;
  const rows = await prisma.labOrder.findMany({
    where: {
      AND: [
        where,
        {
          inPackage: false,
          autoPaidStay: false,
          paidAt: null,
          settledAt: null,
          amountNet: { gt: 0 },
          status: { in: [...LAB_CLOSABLE_STATUSES] },
        },
      ],
    },
    select: { id: true, status: true },
  });
  let closed = 0;
  for (const row of rows) {
    const updated = await prisma.labOrder.updateMany({
      where: { id: row.id, status: row.status },
      data: { status: "CLOSED_UNPAID" },
    });
    if (updated.count !== 1) continue;
    closed += 1;
    await auditClose("LabOrder", row.id, row.status, "unpaid_checkout");
  }
  return closed;
}

/**
 * Past paid-extras (procedure, lab, imaging diagnostic) that were never paid
 * and never completed move to CLOSED_UNPAID. Bookings and resourceId stay.
 * Idempotent: a second pass matches nothing. Package lines are not selected.
 */
export async function sweepClosedUnpaid(
  now = new Date(),
  opts: { dryRun?: boolean } = {},
): Promise<ClosedUnpaidSweepResult> {
  const ymd = todayBakuYmd(now);
  const todayStart = bakuDayBounds(ymd).start;
  const dryRun = opts.dryRun === true;
  let procedures = 0;
  let labs = 0;
  let diagnostics = 0;

  for (let pass = 0; pass < MAX_BATCHES; pass += 1) {
    const rows = await prisma.procedureOrder.findMany({
      where: {
        inPackage: false,
        paidAt: null,
        amountNet: { gt: 0 },
        completedAt: null,
        status: { in: [...PROCEDURE_CLOSABLE_STATUSES] },
        scheduledAt: { lt: todayStart },
      },
      select: {
        id: true,
        inPackage: true,
        paidAt: true,
        amountNet: true,
        status: true,
        scheduledAt: true,
        completedAt: true,
      },
      take: BATCH,
      orderBy: { scheduledAt: "asc" },
    });
    const due = rows.filter((row) =>
      shouldAutoCloseProcedure(
        { ...row, amountNet: Number(row.amountNet) },
        todayStart,
      ),
    );
    if (due.length === 0) break;
    if (dryRun) {
      procedures += due.length;
      break;
    }
    for (const row of due) {
      const updated = await prisma.procedureOrder.updateMany({
        where: { id: row.id, status: row.status },
        data: { status: "CLOSED_UNPAID" },
      });
      if (updated.count === 1) {
        procedures += 1;
        await auditClose("ProcedureOrder", row.id, row.status);
      }
    }
  }

  for (let pass = 0; pass < MAX_BATCHES; pass += 1) {
    const rows = await prisma.labOrder.findMany({
      where: {
        inPackage: false,
        autoPaidStay: false,
        paidAt: null,
        settledAt: null,
        amountNet: { gt: 0 },
        status: { in: [...LAB_CLOSABLE_STATUSES] },
        // In-house (episode OPEN) stays awaiting payment until checkout.
        NOT: { episode: { status: "OPEN" } },
        OR: [
          { scheduledCollectionAt: { lt: todayStart } },
          { scheduledCollectionAt: null, createdAt: { lt: todayStart } },
        ],
      },
      select: {
        id: true,
        inPackage: true,
        paidAt: true,
        settledAt: true,
        autoPaidStay: true,
        amountNet: true,
        status: true,
        scheduledCollectionAt: true,
        createdAt: true,
        testCode: true,
        episode: { select: { status: true } },
        items: {
          orderBy: { sortOrder: "asc" },
          take: 1,
          select: {
            diagnosticService: {
              select: { kind: true, modality: { select: { kind: true, code: true } } },
            },
          },
        },
      },
      take: BATCH,
      orderBy: { createdAt: "asc" },
    });
    const due: LabHit[] = [];
    for (const row of rows) {
      const candidate: LabCloseRow = {
        inPackage: row.inPackage,
        paidAt: row.paidAt,
        settledAt: row.settledAt,
        autoPaidStay: row.autoPaidStay,
        amountNet: Number(row.amountNet),
        status: row.status,
        scheduledCollectionAt: row.scheduledCollectionAt,
        createdAt: row.createdAt,
        episodeOpen: row.episode?.status === "OPEN",
      };
      if (!shouldAutoCloseLab(candidate, todayStart)) continue;
      const svc = row.items[0]?.diagnosticService;
      const kind = (svc?.modality?.kind || svc?.kind || "").toLowerCase();
      const code = (svc?.modality?.code || row.testCode || "").toUpperCase();
      const diagnostic =
        kind === "imaging" || kind === "functional" || code === "USG" || code.startsWith("USG");
      due.push({ ...candidate, id: row.id, diagnostic });
    }
    if (due.length === 0) break;
    if (dryRun) {
      for (const row of due) {
        if (row.diagnostic) diagnostics += 1;
        else labs += 1;
      }
      break;
    }
    for (const row of due) {
      const updated = await prisma.labOrder.updateMany({
        where: {
          id: row.id,
          status: row.status as "ORDERED" | "COLLECTED",
        },
        data: { status: "CLOSED_UNPAID" },
      });
      if (updated.count !== 1) continue;
      if (row.diagnostic) diagnostics += 1;
      else labs += 1;
      await auditClose("LabOrder", row.id, row.status);
    }
  }

  return { dryRun, ymd, procedures, labs, diagnostics };
}
