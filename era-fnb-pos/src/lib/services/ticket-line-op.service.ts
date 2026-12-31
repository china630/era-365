import { TicketLineOp } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  closeEmptySourceTicketInTx,
  recalculateTicketTotals,
  ticketHasNonVoidKitchenLines,
} from "@/lib/ticket-helpers";
import { verifyManagerPin } from "@/lib/services/ticket-payments.service";
import type { VerifiedManagerForOperation } from "@/lib/services/manager-verify-for-operation.service";
import { assertNoBlockingManagerRequests } from "@/lib/services/manager-request-guards.service";
import { findTicketById, findTicketLineOnTicket, listTicketLines } from "@/lib/ticket.service";
import {
  applyLineOpWithOptionalQty,
  InvalidLineOpQtyError,
} from "@/lib/services/ticket-line-partial-op";
import type { VerifiedManager } from "@/lib/manager-pin-verify";

export class TicketLineOpError extends Error {
  readonly httpStatus: number;
  readonly code: string;

  constructor(message: string, httpStatus: number, code: string) {
    super(message);
    this.name = "TicketLineOpError";
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

export type ApplyLineOpInput = {
  op: "VOID" | "IKRAM" | "ZAY";
  reasonId?: string;
  managerPin?: string;
  qty?: number;
  /** Controller already verified manager login + PIN. */
  skipManagerPinVerification?: boolean;
  exceptRequestId?: string;
  /** Parent transaction (e.g. manager-request approve+execute). */
  tx?: import("@/lib/prisma-tx").PrismaTx;
};

async function resolveLineOpReason(
  organizationId: string,
  outletId: string,
  op: "VOID" | "IKRAM" | "ZAY",
  reasonId: string | undefined,
  tx: import("@/lib/prisma-tx").LineOpReasonDb = prisma,
) {
  if (!reasonId?.trim()) return null;
  const reason = await tx.lineOpReason.findFirst({
    where: {
      id: reasonId.trim(),
      organizationId,
      active: true,
      OR: [{ outletId: null }, { outletId: outletId }],
    },
    select: {
      id: true,
      kind: true,
      code: true,
      requiresManager: true,
      labelEn: true,
    },
  });
  if (!reason) {
    throw new TicketLineOpError("Reason not found", 404, "REASON_NOT_FOUND");
  }
  if (reason.kind !== op && reason.kind !== "ANY") {
    throw new TicketLineOpError("Reason kind mismatch", 400, "REASON_KIND");
  }
  return reason;
}

export async function applyTicketLineOp(
  ticketId: string,
  lineId: string,
  organizationId: string,
  actorStaffCode: string,
  input: ApplyLineOpInput,
): Promise<{ ticketId: string; lineId: string; op: string; lines: Awaited<ReturnType<typeof listTicketLines>> }> {
  const ticket = await findTicketById(ticketId);
  if (!ticket) {
    throw new TicketLineOpError("Ticket not found", 404, "NOT_FOUND");
  }
  if (ticket.organizationId !== organizationId) {
    throw new TicketLineOpError("Ticket not found", 404, "NOT_FOUND");
  }
  if (!["OPEN", "HELD"].includes(ticket.status)) {
    throw new TicketLineOpError("Ticket is not open", 400, "TICKET_CLOSED");
  }

  const { assertNoBlockingManagerRequests } = await import(
    "@/lib/services/manager-request-guards.service"
  );
  await assertNoBlockingManagerRequests({
    organizationId,
    ticketId,
    lineIds: [lineId],
    exceptRequestId: input.exceptRequestId,
  });

  const line = await findTicketLineOnTicket(ticketId, lineId);
  if (!line || line.kitchenStatus === "VOID") {
    throw new TicketLineOpError("Line not found", 404, "LINE_NOT_FOUND");
  }

  const reason = await resolveLineOpReason(organizationId, ticket.outletId, input.op, input.reasonId);

  const needsPin =
    reason?.requiresManager === true || input.op === "IKRAM" || input.op === "ZAY";
  if (needsPin && !input.skipManagerPinVerification) {
    await verifyManagerPin(organizationId, input.managerPin);
  }

  const op = input.op as TicketLineOp;
  const now = new Date();

  const runInTx = async (tx: import("@/lib/prisma-tx").PrismaTx) => {
    const liveLine = await tx.ticketLine.findFirst({
      where: { id: lineId, ticketId },
      include: { modifiers: true },
    });
    if (!liveLine || liveLine.kitchenStatus === "VOID") {
      throw new TicketLineOpError("Line not found", 404, "LINE_NOT_FOUND");
    }

    await applyLineOpWithOptionalQty(tx as import("@/lib/prisma-tx").LineOpTx, liveLine, input.qty, () => {
      const patch: {
        lineOp: TicketLineOp;
        lineOpReasonId: string | null;
        lineOpBy: string;
        lineOpAt: Date;
        kitchenStatus?: "VOID";
        notes?: string;
        priceOverrideBy?: string;
      } = {
        lineOp: op,
        lineOpReasonId: reason?.id ?? null,
        lineOpBy: actorStaffCode,
        lineOpAt: now,
      };
      if (op === "VOID") {
        patch.kitchenStatus = "VOID";
        if (reason?.labelEn) patch.notes = reason.labelEn;
      }
      if (op === "IKRAM" || op === "ZAY") {
        patch.priceOverrideBy = actorStaffCode;
      }
      return patch;
    });

    await recalculateTicketTotals(ticketId, tx as import("@/lib/prisma-tx").TicketTotalsDb);
    await closeEmptySourceTicketInTx(tx as import("@/lib/prisma-tx").TicketCloseTx, organizationId, ticketId);
  };

  try {
    if (input.tx) {
      await runInTx(input.tx);
    } else {
      await prisma.$transaction(runInTx);
    }
    if (op === "VOID") {
      const { cancelStockWriteOffForLine } = await import(
        "@/lib/stock-write-off/stock-write-off-queue.service"
      );
      await cancelStockWriteOffForLine(organizationId, lineId);
    }
  } catch (err) {
    if (err instanceof InvalidLineOpQtyError) {
      throw new TicketLineOpError("Invalid quantity", 400, "INVALID_QTY");
    }
    throw err;
  }

  const lines = await listTicketLines(ticketId);
  const kitchenLive = ticketHasNonVoidKitchenLines(lines);

  return {
    ticketId,
    lineId,
    op,
    lines,
    ...(!kitchenLive ? { ticketVoided: true } : {}),
  } as {
    ticketId: string;
    lineId: string;
    op: string;
    lines: typeof lines;
    ticketVoided?: boolean;
  };
}

export type BatchLineOpItem = {
  lineId: string;
  op: "VOID" | "IKRAM" | "ZAY";
  reasonId?: string;
  qty?: number;
};

export async function applyTicketLineOpsBatch(
  ticketId: string,
  organizationId: string,
  actorStaffCode: string,
  items: BatchLineOpItem[],
  batchAuth?: { verifiedManager?: VerifiedManagerForOperation; skipManagerPin?: boolean },
): Promise<{
  ticketId: string;
  count: number;
  lines: Awaited<ReturnType<typeof listTicketLines>>;
  ticketVoided?: boolean;
  manager?: VerifiedManagerForOperation;
}> {
  if (items.length === 0) {
    throw new TicketLineOpError("No lines", 400, "EMPTY_BATCH");
  }

  const ticket = await findTicketById(ticketId);
  if (!ticket || ticket.organizationId !== organizationId) {
    throw new TicketLineOpError("Ticket not found", 404, "NOT_FOUND");
  }
  if (!["OPEN", "HELD"].includes(ticket.status)) {
    throw new TicketLineOpError("Ticket is not open", 400, "TICKET_CLOSED");
  }

  await assertNoBlockingManagerRequests({
    organizationId,
    ticketId,
    lineIds: items.map((item) => item.lineId),
  });

  const needsPin = items.some((item) => item.op === "IKRAM" || item.op === "ZAY");
  const manager = batchAuth?.verifiedManager;
  const skipPin = batchAuth?.skipManagerPin === true;

  try {
  await prisma.$transaction(async (tx) => {
    for (const item of items) {
      const line = await tx.ticketLine.findFirst({
        where: { id: item.lineId, ticketId, organizationId },
        include: { modifiers: true },
      });
      if (!line || line.kitchenStatus === "VOID") {
        throw new TicketLineOpError("Line not found", 404, "LINE_NOT_FOUND");
      }

      const reason = await resolveLineOpReason(
        organizationId,
        ticket.outletId,
        item.op,
        item.reasonId,
        tx as import("@/lib/prisma-tx").LineOpReasonDb,
      );

      const lineNeedsPin =
        reason?.requiresManager === true || item.op === "IKRAM" || item.op === "ZAY";
      if (lineNeedsPin && !skipPin) {
        if (!manager) {
          throw new TicketLineOpError("Manager confirmation required", 403, "MANAGER_CONFIRMATION_REQUIRED");
        }
      }

      const op = item.op as TicketLineOp;
      const now = new Date();

      await applyLineOpWithOptionalQty(tx as import("@/lib/prisma-tx").LineOpTx, line, item.qty, () => {
        const update: {
          lineOp: TicketLineOp;
          lineOpReasonId: string | null;
          lineOpBy: string;
          lineOpAt: Date;
          kitchenStatus?: "VOID";
          notes?: string;
          priceOverrideBy?: string;
        } = {
          lineOp: op,
          lineOpReasonId: reason?.id ?? null,
          lineOpBy: actorStaffCode,
          lineOpAt: now,
        };
        if (op === "VOID") {
          update.kitchenStatus = "VOID";
          if (reason?.labelEn) update.notes = reason.labelEn;
        }
        if (op === "IKRAM" || op === "ZAY") {
          update.priceOverrideBy = actorStaffCode;
        }
        return update;
      });
    }

    await recalculateTicketTotals(ticketId, tx as import("@/lib/prisma-tx").TicketTotalsDb);
    await closeEmptySourceTicketInTx(tx as import("@/lib/prisma-tx").TicketCloseTx, organizationId, ticketId);
  });
  } catch (err) {
    if (err instanceof InvalidLineOpQtyError) {
      throw new TicketLineOpError("Invalid quantity", 400, "INVALID_QTY");
    }
    throw err;
  }

  const lines = await listTicketLines(ticketId);
  const kitchenLive = ticketHasNonVoidKitchenLines(lines);

  return {
    ticketId,
    count: items.length,
    lines,
    ...(!kitchenLive ? { ticketVoided: true } : {}),
    ...(manager ? { manager } : {}),
  };
}