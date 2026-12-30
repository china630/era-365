import { releaseTableForTicket } from "@/lib/ticket-helpers";
import { recalculateTicketTotals } from "@/lib/ticket-helpers";
import {
  findOpenTicketInOrg,
  findPosTableInOutlet,
  listTicketLines,
  markTicketVoided,
  moveTicketToTable,
  setTicketDiscountAmountAzn,
  setTicketDiscountPercent,
  voidAllLiveTicketLines,
} from "@/lib/ticket.service";
import { applyTicketLineOp } from "@/lib/services/ticket-line-op.service";
import { mergeTicketsIntoTarget } from "@/lib/services/ticket-merge.service";
import { executeOutletTransfer } from "@/lib/services/ticket-outlet-transfer.service";
import { isBillableTicketLine } from "@/lib/ticket-line-billing";
import type { ManagerOperationType } from "@/lib/manager-operation-types";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { PrismaTx } from "@/lib/prisma-tx";
import { ManagerRequestGuardError } from "@/lib/services/manager-request-guards.service";

export class ExecuteManagerRequestError extends Error {
  readonly httpStatus: number;
  readonly code: string;

  constructor(message: string, httpStatus: number, code: string) {
    super(message);
    this.name = "ExecuteManagerRequestError";
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

export async function executeManagerRequestOperation(input: {
  organizationId: string;
  operationType: ManagerOperationType;
  paramsJson: Prisma.JsonValue;
  ticketId: string;
  actorStaffCode: string;
  approvedRequestId?: string;
  tx?: PrismaTx;
}): Promise<unknown> {
  const lineOpOpts = {
    skipManagerPinVerification: true,
    exceptRequestId: input.approvedRequestId,
    tx: input.tx,
  };
  const params =
    input.paramsJson && typeof input.paramsJson === "object" && !Array.isArray(input.paramsJson)
      ? (input.paramsJson as Record<string, unknown>)
      : {};

  switch (input.operationType) {
    case "VOID_LINE": {
      const lineId = String(params.lineId ?? "");
      if (!lineId) throw new ExecuteManagerRequestError("Missing lineId", 400, "INVALID_PARAMS");
      return applyTicketLineOp(input.ticketId, lineId, input.organizationId, input.actorStaffCode, {
        op: "VOID",
        reasonId: typeof params.reasonId === "string" ? params.reasonId : undefined,
        qty: typeof params.qty === "number" ? params.qty : undefined,
        ...lineOpOpts,
      });
    }
    case "IKRAM": {
      const lineId = String(params.lineId ?? "");
      return applyTicketLineOp(input.ticketId, lineId, input.organizationId, input.actorStaffCode, {
        op: "IKRAM",
        reasonId: typeof params.reasonId === "string" ? params.reasonId : undefined,
        qty: typeof params.qty === "number" ? params.qty : undefined,
        ...lineOpOpts,
      });
    }
    case "ZAYI": {
      const lineId = String(params.lineId ?? "");
      return applyTicketLineOp(input.ticketId, lineId, input.organizationId, input.actorStaffCode, {
        op: "ZAY",
        reasonId: typeof params.reasonId === "string" ? params.reasonId : undefined,
        qty: typeof params.qty === "number" ? params.qty : undefined,
        ...lineOpOpts,
      });
    }
    case "VOID_CHECK": {
      const ticket = await findOpenTicketInOrg(input.ticketId, input.organizationId);
      if (!ticket) throw new ExecuteManagerRequestError("Ticket not found", 404, "NOT_FOUND");
      const db = input.tx ?? prisma;
      await db.ticketLine.updateMany({
        where: { ticketId: input.ticketId, kitchenStatus: { not: "VOID" } },
        data: { kitchenStatus: "VOID", notes: "till correction" },
      });
      await db.ticket.update({
        where: { id: input.ticketId },
        data: { status: "VOID", subtotalAzn: 0, totalAzn: 0, closedAt: new Date() },
      });
      await releaseTableForTicket(
        input.ticketId,
        ticket.tableId,
        db as import("@/lib/prisma-tx").TicketCloseTx,
      );
      return { id: input.ticketId, status: "VOID", released: true };
    }
    case "MOVE_TABLE": {
      const tableId = String(params.tableId ?? "");
      const ticket = await findOpenTicketInOrg(input.ticketId, input.organizationId);
      if (!ticket) throw new ExecuteManagerRequestError("Open ticket required", 400, "TICKET_CLOSED");
      const table = await findPosTableInOutlet(tableId, ticket.outletId);
      if (!table) throw new ExecuteManagerRequestError("Table not found", 404, "TABLE_NOT_FOUND");
      if (table.currentTicketId && table.currentTicketId !== input.ticketId) {
        throw new ExecuteManagerRequestError("Table occupied", 409, "TABLE_OCCUPIED");
      }
      await moveTicketToTable(input.ticketId, table.id);
      return { ticketId: input.ticketId, tableId: table.id };
    }
    case "MERGE_TABLES": {
      const sourceTicketId = String(params.sourceTicketId ?? "");
      return mergeTicketsIntoTarget(
        input.organizationId,
        input.ticketId,
        sourceTicketId,
        input.tx,
      );
    }
    case "TRANSFER_OUTLET_TABLE": {
      return executeOutletTransfer({
        organizationId: input.organizationId,
        sourceTicketId: input.ticketId,
        mode: "FULL_TABLE",
        targetOutletId: String(params.targetOutletId ?? ""),
        targetTableId: String(params.targetTableId ?? ""),
        actorStaffCode: input.actorStaffCode,
      });
    }
    case "TRANSFER_OUTLET_MERGE": {
      return executeOutletTransfer({
        organizationId: input.organizationId,
        sourceTicketId: String(params.sourceTicketId ?? input.ticketId),
        mode: "MERGE",
        targetOutletId: String(params.targetOutletId ?? ""),
        targetTicketId: input.ticketId,
        actorStaffCode: input.actorStaffCode,
      });
    }
    case "TRANSFER_OUTLET_LINES": {
      return executeOutletTransfer({
        organizationId: input.organizationId,
        sourceTicketId: input.ticketId,
        mode: "LINES",
        targetOutletId: String(params.targetOutletId ?? ""),
        targetTableId: params.targetTableId ? String(params.targetTableId) : null,
        targetTicketId: params.targetTicketId ? String(params.targetTicketId) : null,
        lineIds: Array.isArray(params.lineIds) ? params.lineIds.map(String) : [],
        actorStaffCode: input.actorStaffCode,
      });
    }
    case "DISCOUNT": {
      const ticket = await findOpenTicketInOrg(input.ticketId, input.organizationId);
      if (!ticket) throw new ExecuteManagerRequestError("Ticket not found", 404, "NOT_FOUND");
      const lines = await listTicketLines(input.ticketId);
      const subtotal = lines.reduce((sum, line) => {
        if (!isBillableTicketLine(line)) return sum;
        return sum + line.qty * Number(line.unitPriceAzn);
      }, 0);
      if (params.discountAmountAzn != null) {
        const amount = Number(params.discountAmountAzn);
        if (amount > subtotal + 0.001) {
          throw new ExecuteManagerRequestError("Discount too high", 400, "DISCOUNT_TOO_HIGH");
        }
        await setTicketDiscountAmountAzn(input.ticketId, amount);
      } else if (params.discountPercent != null) {
        await setTicketDiscountPercent(input.ticketId, Number(params.discountPercent));
      } else {
        throw new ExecuteManagerRequestError("Discount required", 400, "INVALID_PARAMS");
      }
      return recalculateTicketTotals(input.ticketId);
    }
    default:
      throw new ExecuteManagerRequestError("Unsupported operation", 400, "UNSUPPORTED_OP");
  }
}

export async function countPendingManagerRequestsForOpenTickets(outletId: string): Promise<number> {
  const open = await prisma.ticket.findMany({
    where: { outletId, status: { in: ["OPEN", "HELD"] } },
    select: { id: true },
  });
  if (open.length === 0) return 0;
  return prisma.fnbManagerRequest.count({
    where: {
      ticketId: { in: open.map((t) => t.id) },
      status: "PENDING",
    },
  });
}

export async function listPendingManagerRequestsForOpenTickets(outletId: string) {
  const open = await prisma.ticket.findMany({
    where: { outletId, status: { in: ["OPEN", "HELD"] } },
    select: { id: true },
  });
  if (open.length === 0) return [];
  const ticketIds = open.map((t) => t.id);
  return prisma.fnbManagerRequest.findMany({
    where: { ticketId: { in: ticketIds }, status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
}