import { assertTenantRawOrganizationId } from "@era/satellite-kit";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { PrismaTx } from "@/lib/prisma-tx";
import { isShiftStale } from "@/lib/business-day";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import {
  closeEmptySourceTicketInTx,
  recalculateTicketTotals,
  releaseTableForTicket,
} from "@/lib/ticket-helpers";
import { ensureOpenTicketOnFreeTable } from "@/lib/services/ticket-merge.service";
import { TicketMoveError } from "@/lib/services/ticket-move-error";
import { insertOpenPosShiftOrGetExisting } from "@/lib/open-shift";
import { recordFbAudit } from "@/lib/satellite-audit";
import { enqueueKitchenMoveChit } from "@/lib/kitchen-aux-print.service";
import {
  computeServiceAzn,
  outletsAllowCrossTransfer,
  remapSeatNumbers,
  sumBillableSubtotal,
  type OutletTransferMode,
} from "@/lib/ticket-outlet-transfer.pure";
import {
  TicketOutletTransferError,
  asTicketOutletTransferError,
} from "@/lib/services/ticket-outlet-transfer-error";
import { ensureClientOp } from "@/lib/client-op";

const PAYMENT_BLOCK_MSG =
  "Check already has payment or fiscal document. Cross-outlet transfer is not available.";

type TicketTransferGuardDb = Pick<typeof prisma, "ticket" | "ticketPayment"> | PrismaTx;

async function assertTicketsTransferable(
  organizationId: string,
  ticketIds: string[],
  db: TicketTransferGuardDb = prisma,
): Promise<void> {
  for (const ticketId of ticketIds) {
    const ticket = await db.ticket.findFirst({
      where: { id: ticketId, organizationId },
      select: {
        id: true,
        status: true,
        fiscalStatus: true,
        settlementPendingId: true,
        hubFiscalReceiptId: true,
        paymentMethod: true,
      },
    });
    if (!ticket) {
      throw new TicketOutletTransferError("Ticket not found", 404, "NOT_FOUND");
    }
    if (!["OPEN", "HELD"].includes(ticket.status)) {
      throw new TicketOutletTransferError("Ticket is not open", 400, "TICKET_CLOSED");
    }
    if (ticket.status === "PENDING_HUB" as typeof ticket.status) {
      throw new TicketOutletTransferError("Ticket is pending hub settlement", 400, "PENDING_HUB");
    }
    if (ticket.fiscalStatus !== "NONE") {
      throw new TicketOutletTransferError(PAYMENT_BLOCK_MSG, 409, "PAYMENT_OR_FISCAL");
    }
    if (ticket.settlementPendingId || ticket.hubFiscalReceiptId || ticket.paymentMethod) {
      throw new TicketOutletTransferError(PAYMENT_BLOCK_MSG, 409, "PAYMENT_OR_FISCAL");
    }
    const payCount = await db.ticketPayment.count({
      where: { ticketId, organizationId, status: "APPROVED" },
    });
    if (payCount > 0) {
      throw new TicketOutletTransferError(PAYMENT_BLOCK_MSG, 409, "PAYMENT_OR_FISCAL");
    }
  }
}

function assertDiscountRules(
  source: { discountAzn: Prisma.Decimal; discountPercent: Prisma.Decimal },
  mode: OutletTransferMode,
  lineIds: string[] | null,
  targetHasDiscount: boolean,
): void {
  const hasSourceDiscount =
    Number(source.discountAzn) > 0 || Number(source.discountPercent) > 0;
  if (hasSourceDiscount && mode !== "FULL_TABLE") {
    throw new TicketOutletTransferError(
      "Remove check-level discount before partial cross-outlet transfer",
      409,
      "DISCOUNT_BLOCKS_PARTIAL",
    );
  }
  if (targetHasDiscount && mode !== "FULL_TABLE") {
    throw new TicketOutletTransferError(
      "Target check has a discount — merge or partial transfer is blocked",
      409,
      "TARGET_DISCOUNT",
    );
  }
}

async function invalidatePrecheckJobs(ticketId: string, organizationId: string, tx: PrismaTx) {
  await tx.printJob.updateMany({
    where: {
      organizationId,
      ticketId,
      type: "PRECHECK",
      status: { in: ["QUEUED", "PRINTING"] },
    },
    data: { status: "FAILED", lastError: "precheck_invalidated_transfer" },
  });
}

async function ensureTargetShiftId(
  tx: PrismaTx,
  organizationId: string,
  targetOutletId: string,
  targetOutletName: string,
  openedBy: string | null,
): Promise<string> {
  const profile = await getFnbOrgProfile(organizationId);
  const open = await tx.posShift.findFirst({
    where: { outletId: targetOutletId, status: "OPEN" },
    orderBy: { openedAt: "desc" },
  });
  if (open) {
    if (isShiftStale(open.openedAt, new Date(), profile.businessDayStart)) {
      throw new TicketOutletTransferError(
        `Previous business day shift is still open at ${targetOutletName}`,
        409,
        "TARGET_SHIFT_STALE",
      );
    }
    return open.id;
  }
  const outlet = await tx.outlet.findFirst({
    where: { id: targetOutletId, organizationId },
    select: { id: true, code: true, organizationId: true, capTill: true },
  });
  if (!outlet) throw new TicketOutletTransferError("Target outlet not found", 404, "NOT_FOUND");
  const { shift } = await insertOpenPosShiftOrGetExisting(tx as import("@prisma/client").Prisma.TransactionClient, {
    organizationId: outlet.organizationId,
    outletId: outlet.id,
    openingCash: 0,
    openedBy,
    fiscalDeviceId: null,
    bankTerminalId: null,
    automatic: true,
  });
  return shift.id;
}

async function applyServicePctToTicket(
  tx: Pick<typeof prisma, "ticket" | "ticketLine">,
  ticketId: string,
  outletServicePct: number,
): Promise<void> {
  const lines = await tx.ticketLine.findMany({
    where: { ticketId, kitchenStatus: { not: "VOID" } },
  });
  const subtotal = sumBillableSubtotal(lines);
  const serviceAzn = computeServiceAzn(subtotal, outletServicePct);
  await tx.ticket.update({
    where: { id: ticketId },
    data: {
      servicePct: outletServicePct,
      serviceAzn,
    },
  });
  await recalculateTicketTotals(ticketId, tx as import("@/lib/prisma-tx").TicketTotalsDb);
}

export type OutletTransferPreview = {
  targetOutletId: string;
  targetOutletName: string;
  targetTableCode: string | null;
  targetTicketId: string | null;
  movedSubtotalAzn: number;
  serviceBeforeAzn: number;
  serviceAfterAzn: number;
  totalAfterAzn: number;
};

export async function previewOutletTransfer(input: {
  organizationId: string;
  sourceTicketId: string;
  mode: OutletTransferMode;
  targetOutletId: string;
  targetTableId?: string | null;
  targetTicketId?: string | null;
  lineIds?: string[] | null;
}): Promise<OutletTransferPreview> {
  const source = await prisma.ticket.findFirst({
    where: { id: input.sourceTicketId, organizationId: input.organizationId },
    include: { lines: true, outlet: true },
  });
  if (!source) throw new TicketOutletTransferError("Ticket not found", 404, "NOT_FOUND");
  if (source.outletId === input.targetOutletId) {
    throw new TicketOutletTransferError("Use within-outlet move APIs", 400, "SAME_OUTLET");
  }
  const targetOutlet = await prisma.outlet.findFirst({
    where: { id: input.targetOutletId, organizationId: input.organizationId, active: true },
  });
  if (!targetOutlet) {
    throw new TicketOutletTransferError("Target outlet not available", 404, "TARGET_OUTLET");
  }
  if (!outletsAllowCrossTransfer(source.outlet, targetOutlet)) {
    throw new TicketOutletTransferError("Transfer between these outlets is not allowed", 403, "OUTLET_PAIR_BLOCKED");
  }

  const ids =
    input.mode === "FULL_TABLE"
      ? source.lines.filter((l) => l.kitchenStatus !== "VOID").map((l) => l.id)
      : (input.lineIds ?? []);
  const movingLines = source.lines.filter((l) => ids.includes(l.id));
  const movedSubtotal = sumBillableSubtotal(movingLines);

  let targetTicket = input.targetTicketId
    ? await prisma.ticket.findFirst({
        where: { id: input.targetTicketId, organizationId: input.organizationId },
        include: { lines: true },
      })
    : null;
  if (input.mode === "MERGE" && !targetTicket) {
    throw new TicketOutletTransferError("Target check required for merge", 400, "TARGET_REQUIRED");
  }

  const targetHasDiscount =
    targetTicket != null &&
    (Number(targetTicket.discountAzn) > 0 || Number(targetTicket.discountPercent) > 0);
  assertDiscountRules(source, input.mode, ids, targetHasDiscount);

  const serviceBeforeAzn = Number(source.serviceAzn);
  const targetSubtotal =
    (targetTicket ? sumBillableSubtotal(targetTicket.lines) : 0) + movedSubtotal;
  const serviceAfterAzn = computeServiceAzn(
    targetSubtotal,
    Number(targetOutlet.serviceChargePct),
  );

  let targetTableCode: string | null = null;
  if (input.targetTableId) {
    const tbl = await prisma.posTable.findFirst({
      where: {
        id: input.targetTableId,
        organizationId: input.organizationId,
        outletId: input.targetOutletId,
      },
    });
    targetTableCode = tbl?.code ?? null;
  } else if (targetTicket?.tableId) {
    const tbl = await prisma.posTable.findFirst({ where: { id: targetTicket.tableId } });
    targetTableCode = tbl?.code ?? null;
  }

  const discountAzn = targetTicket ? Number(targetTicket.discountAzn) : Number(source.discountAzn);
  const totalAfterAzn = Math.max(0, Math.round((targetSubtotal - discountAzn + serviceAfterAzn) * 100) / 100);

  return {
    targetOutletId: targetOutlet.id,
    targetOutletName: targetOutlet.name,
    targetTableCode,
    targetTicketId: targetTicket?.id ?? (input.mode === "FULL_TABLE" ? source.id : null),
    movedSubtotalAzn: movedSubtotal,
    serviceBeforeAzn,
    serviceAfterAzn,
    totalAfterAzn,
  };
}

async function notifyTransfer(
  organizationId: string,
  sourceOutletId: string,
  targetOutletId: string,
  ticketId: string,
  payload: Record<string, unknown>,
) {
  const base = {
    organizationId,
    ticketId,
    lineId: ticketId,
    kind: "OUTLET_TRANSFER",
    payload,
  };
  await prisma.fnbWaiterNotification.createMany({
    data: [
      { ...base, outletId: sourceOutletId, recipientStaffRosterId: null },
      { ...base, outletId: targetOutletId, recipientStaffRosterId: null },
    ],
  });
}

export async function executeOutletTransfer(input: {
  organizationId: string;
  sourceTicketId: string;
  mode: OutletTransferMode;
  targetOutletId: string;
  targetTableId?: string | null;
  targetTicketId?: string | null;
  lineIds?: string[] | null;
  waiterLabel?: string | null;
  openedBy?: string | null;
  idempotencyKey?: string | null;
  actorStaffCode?: string | null;
}): Promise<Record<string, unknown>> {
  const endpoint = "tickets.outletTransfer";
  const runTransfer = async (): Promise<Record<string, unknown>> => {
    await assertTicketsTransferable(input.organizationId, [input.sourceTicketId]);
    const source = await prisma.ticket.findFirst({
      where: { id: input.sourceTicketId, organizationId: input.organizationId },
      include: { lines: true, outlet: true, table: true },
    });
    if (!source) throw new TicketOutletTransferError("Ticket not found", 404, "NOT_FOUND");
    if (source.outletId === input.targetOutletId) {
      throw new TicketOutletTransferError("Same outlet", 400, "SAME_OUTLET");
    }

    const targetOutlet = await prisma.outlet.findFirst({
      where: { id: input.targetOutletId, organizationId: input.organizationId, active: true },
    });
    if (!targetOutlet) {
      throw new TicketOutletTransferError("Target outlet not available", 404, "TARGET_OUTLET");
    }
    if (!outletsAllowCrossTransfer(source.outlet, targetOutlet)) {
      throw new TicketOutletTransferError("Outlet pair blocked", 403, "OUTLET_PAIR_BLOCKED");
    }

    const lineIds =
      input.mode === "FULL_TABLE" || input.mode === "MERGE"
        ? source.lines.filter((l) => l.kitchenStatus !== "VOID").map((l) => l.id)
        : (input.lineIds ?? []);
    if (lineIds.length === 0) {
      throw new TicketOutletTransferError("No lines to transfer", 400, "EMPTY_TRANSFER");
    }

    const firedLineIds = source.lines
      .filter((l) => lineIds.includes(l.id) && l.kitchenStatus !== "NEW" && l.kitchenStatus !== "VOID")
      .map((l) => l.id);

    const lockIds = [source.outletId, input.targetOutletId].sort();
    const result = await prisma.$transaction(async (rawTx) => {
      const tx = rawTx as PrismaTx;
      const orgId = assertTenantRawOrganizationId(input.organizationId);
      for (const oid of lockIds) {
        await tx.$executeRaw`SELECT id FROM outlets WHERE id = ${oid} AND organization_id = ${orgId} FOR UPDATE`;
      }

      const freshSource = await tx.ticket.findFirst({
        where: { id: source.id, organizationId: input.organizationId },
        include: { lines: true, outlet: true, table: true },
      });
      if (!freshSource || !["OPEN", "HELD"].includes(freshSource.status)) {
        throw new TicketOutletTransferError("Source ticket closed", 409, "TICKET_CLOSED");
      }

      let targetTicketId = input.targetTicketId?.trim() || null;
      let targetTableId = input.targetTableId?.trim() || null;

      if (input.mode === "FULL_TABLE") {
        if (!targetTableId) {
          throw new TicketOutletTransferError("Free target table required", 400, "TABLE_REQUIRED");
        }
        const table = await tx.posTable.findFirst({
          where: {
            id: targetTableId,
            organizationId: input.organizationId,
            outletId: input.targetOutletId,
          },
        });
        if (!table) throw new TicketOutletTransferError("Target table not found", 404, "TABLE_NOT_FOUND");
        if (table.currentTicketId && table.currentTicketId !== freshSource.id) {
          throw new TicketOutletTransferError("Target table is occupied", 409, "TABLE_OCCUPIED");
        }
        const shiftId = await ensureTargetShiftId(
          tx,
          input.organizationId,
          input.targetOutletId,
          targetOutlet.name,
          input.openedBy ?? null,
        );
        await invalidatePrecheckJobs(freshSource.id, input.organizationId, tx);
        const fromTableId = freshSource.tableId;
        await tx.ticket.update({
          where: { id: freshSource.id },
          data: {
            outletId: input.targetOutletId,
            tableId: table.id,
            shiftId,
          },
        });
        if (fromTableId) {
          await releaseTableForTicket(
            freshSource.id,
            fromTableId,
            tx as import("@/lib/prisma-tx").TicketCloseTx,
          );
        }
        await tx.posTable.update({
          where: { id: table.id },
          data: { status: "OCCUPIED", currentTicketId: freshSource.id },
        });
        await applyServicePctToTicket(
          tx as Pick<typeof prisma, "ticket" | "ticketLine">,
          freshSource.id,
          Number(targetOutlet.serviceChargePct),
        );
        return {
          mode: input.mode,
          ticketId: freshSource.id,
          sourceOutletId: source.outletId,
          targetOutletId: input.targetOutletId,
          targetTableId: table.id,
          lineIds,
          firedLineIds,
        };
      }

      if (targetTicketId) {
        const tDisc = await tx.ticket.findFirst({
          where: { id: targetTicketId, organizationId: input.organizationId },
        });
        const hasDisc =
          tDisc != null &&
          (Number(tDisc.discountAzn) > 0 || Number(tDisc.discountPercent) > 0);
        assertDiscountRules(freshSource, input.mode, lineIds, hasDisc);
      } else {
        assertDiscountRules(freshSource, input.mode, lineIds, false);
      }

      if (!targetTicketId && targetTableId) {
        targetTicketId = await ensureOpenTicketOnFreeTable(
          input.organizationId,
          input.targetOutletId,
          targetTableId,
          input.waiterLabel,
          tx as Pick<typeof prisma, "posTable" | "ticket">,
        );
      }
      if (!targetTicketId) {
        throw new TicketOutletTransferError("Target check or table required", 400, "TARGET_REQUIRED");
      }

      await assertTicketsTransferable(input.organizationId, [targetTicketId], tx);

      const targetTicket = await tx.ticket.findFirst({
        where: { id: targetTicketId, organizationId: input.organizationId },
        include: { lines: true },
      });
      if (!targetTicket || !["OPEN", "HELD"].includes(targetTicket.status)) {
        throw new TicketOutletTransferError("Target ticket closed", 400, "TARGET_CLOSED");
      }
      if (targetTicket.outletId !== input.targetOutletId) {
        throw new TicketOutletTransferError("Target ticket outlet mismatch", 400, "OUTLET_MISMATCH");
      }

      const shiftId = await ensureTargetShiftId(
        tx,
        input.organizationId,
        input.targetOutletId,
        targetOutlet.name,
        input.openedBy ?? null,
      );
      await tx.ticket.update({
        where: { id: targetTicketId },
        data: { shiftId },
      });

      const occupied = new Set<number>(
        targetTicket.lines
          .map((l: { seatNo: number | null }) => l.seatNo)
          .filter((s: number | null): s is number => s != null && s > 0),
      );
      const moving = freshSource.lines.filter((l: { id: string }) => lineIds.includes(l.id));
      const seatMap = remapSeatNumbers(
        moving.map((l: { seatNo: number | null }) => l.seatNo),
        occupied,
      );

      for (const lineId of lineIds) {
        const line = await tx.ticketLine.findFirst({
          where: { id: lineId, ticketId: freshSource.id, organizationId: input.organizationId },
        });
        if (!line) throw new TicketOutletTransferError("Line not found", 404, "LINE_NOT_FOUND");
        const seat =
          line.seatNo != null && seatMap.has(line.seatNo) ? seatMap.get(line.seatNo)! : line.seatNo;
        await tx.ticketLine.update({
          where: { id: lineId },
          data: {
            ticketId: targetTicketId,
            movedFromTicketId: freshSource.id,
            seatNo: seat,
          },
        });
      }

      await recalculateTicketTotals(targetTicketId, tx as import("@/lib/prisma-tx").TicketTotalsDb);
      await applyServicePctToTicket(
        tx as Pick<typeof prisma, "ticket" | "ticketLine">,
        targetTicketId,
        Number(targetOutlet.serviceChargePct),
      );

      if (input.mode === "MERGE") {
        const combinedTips =
          Math.round((Number(freshSource.tipAzn) + Number(targetTicket.tipAzn)) * 100) / 100;
        await tx.ticket.update({
          where: { id: targetTicketId },
          data: { tipAzn: combinedTips },
        });
        await tx.ticket.update({
          where: { id: freshSource.id },
          data: {
            status: "CLOSED",
            mergedIntoTicketId: targetTicketId,
            closedAt: new Date(),
            subtotalAzn: 0,
            totalAzn: 0,
            serviceAzn: 0,
            tipAzn: 0,
          },
        });
        await releaseTableForTicket(
          freshSource.id,
          freshSource.tableId,
          tx as import("@/lib/prisma-tx").TicketCloseTx,
        );
      } else {
        await recalculateTicketTotals(freshSource.id, tx as import("@/lib/prisma-tx").TicketTotalsDb);
        await closeEmptySourceTicketInTx(
          tx as import("@/lib/prisma-tx").TicketCloseTx,
          input.organizationId,
          freshSource.id,
        );
      }

      await invalidatePrecheckJobs(freshSource.id, input.organizationId, tx);
      await invalidatePrecheckJobs(targetTicketId, input.organizationId, tx);

      return {
        mode: input.mode,
        sourceTicketId: freshSource.id,
        targetTicketId,
        sourceOutletId: source.outletId,
        targetOutletId: input.targetOutletId,
        lineIds,
        firedLineIds,
      };
    });

    if ((result.firedLineIds as string[]).length > 0) {
      await enqueueKitchenMoveChit({
        organizationId: input.organizationId,
        ticketId:
          result.mode === "FULL_TABLE"
            ? (result.ticketId as string)
            : (result.targetTicketId as string),
        lineIds: result.firedLineIds as string[],
        kitchenOutletId: source.outletId,
      });
    }

    const targetTableId =
      "targetTableId" in result ? (result.targetTableId as string | undefined) : undefined;
    const targetTable = targetTableId
      ? await prisma.posTable.findFirst({ where: { id: targetTableId } })
      : null;

    await notifyTransfer(
      input.organizationId,
      source.outletId,
      input.targetOutletId,
      result.mode === "FULL_TABLE"
        ? (result.ticketId as string)
        : (result.targetTicketId as string),
      {
        mode: result.mode,
        sourceOutletCode: source.outlet.code,
        targetOutletCode: targetOutlet.code,
        targetTableCode: targetTable?.code ?? null,
        lineCount: (result.lineIds as string[]).length,
      },
    );

    await recordFbAudit(
      { userId: input.actorStaffCode ?? undefined },
      "Ticket",
      source.id,
      "TRANSFER_OUTLET",
      result,
    );

    return result;
  };

  try {
    const idem = input.idempotencyKey?.trim();
    const { body } = await ensureClientOp(input.organizationId, idem, endpoint, runTransfer);
    return body;
  } catch (err) {
    if (err instanceof TicketMoveError) {
      throw new TicketOutletTransferError(err.message, 400, err.code);
    }
    throw asTicketOutletTransferError(err);
  }
}

export async function listTransferTargetOutlets(organizationId: string, sourceOutletId: string) {
  const source = await prisma.outlet.findFirst({
    where: { id: sourceOutletId, organizationId },
  });
  if (!source) return [];
  const outlets = await prisma.outlet.findMany({
    where: { organizationId, active: true, id: { not: sourceOutletId } },
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true, propertyCode: true, active: true },
  });
  return outlets.filter((o) => outletsAllowCrossTransfer(source, o));
}

export async function listTransferTargetTables(
  organizationId: string,
  targetOutletId: string,
  sessionOutletId: string,
) {
  if (targetOutletId !== sessionOutletId) {
    const [rows, openTickets] = await Promise.all([
      prisma.posTable.findMany({
        where: { organizationId, outletId: targetOutletId },
        orderBy: { code: "asc" },
        select: {
          id: true,
          code: true,
          name: true,
          status: true,
          currentTicketId: true,
          hallId: true,
        },
      }),
      prisma.ticket.findMany({
        where: {
          organizationId,
          outletId: targetOutletId,
          status: { in: ["OPEN", "HELD"] },
        },
        select: {
          id: true,
          waiterLabel: true,
          totalAzn: true,
          table: { select: { code: true, name: true } },
        },
      }),
    ]);
    return {
      tables: rows.map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        hallId: row.hallId,
        state: row.currentTicketId ? "OCCUPIED" : row.status,
        openTicketId: row.currentTicketId,
      })),
      openTickets,
    };
  }
  const openTickets = await prisma.ticket.findMany({
    where: {
      organizationId,
      outletId: targetOutletId,
      status: { in: ["OPEN", "HELD"] },
    },
    select: {
      id: true,
      waiterLabel: true,
      totalAzn: true,
      table: { select: { code: true, name: true } },
    },
  });
  const tables = await prisma.posTable.findMany({
    where: { organizationId, outletId: targetOutletId },
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
      currentTicketId: true,
      hallId: true,
    },
  });
  return {
    tables: tables.map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      hallId: row.hallId,
      state: row.currentTicketId ? "OCCUPIED" : row.status,
      openTicketId: row.currentTicketId,
    })),
    openTickets,
  };
}