import { FnbManagerRequestStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ManagerOperationType } from "@/lib/manager-operation-types";
import { businessDayBounds, currentBusinessDayKey } from "@/lib/business-day";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { findTicketById, findTicketLineOnTicket } from "@/lib/ticket.service";

export class ManagerRequestGuardError extends Error {
  readonly httpStatus: number;
  readonly code: string;

  constructor(message: string, httpStatus: number, code: string) {
    super(message);
    this.name = "ManagerRequestGuardError";
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

const ACTIVE_STATUSES: FnbManagerRequestStatus[] = [FnbManagerRequestStatus.PENDING];

export async function expireStaleManagerRequestsForOrg(organizationId: string): Promise<void> {
  const now = new Date();
  await prisma.fnbManagerRequest.updateMany({
    where: {
      organizationId,
      status: FnbManagerRequestStatus.PENDING,
      expiresAt: { lt: now },
    },
    data: { status: FnbManagerRequestStatus.EXPIRED },
  });
}

export async function computeRequestExpiresAt(organizationId: string, outletId: string): Promise<Date> {
  const profile = await getFnbOrgProfile(organizationId);
  const dayKey = currentBusinessDayKey(new Date(), profile.businessDayStart);
  const { end } = businessDayBounds(dayKey, profile.businessDayStart);
  return end;
}

function affectedLineIdsFromParams(params: Prisma.JsonValue, op: ManagerOperationType): string[] {
  if (!params || typeof params !== "object" || Array.isArray(params)) return [];
  const raw = params as Record<string, unknown>;
  if (op === "VOID_LINE" && typeof raw.lineId === "string") return [raw.lineId];
  if (op === "IKRAM" || op === "ZAYI" || op === "TRANSFER_OUTLET_LINES") {
    if (typeof raw.lineId === "string") return [raw.lineId];
    if (Array.isArray(raw.lineIds)) {
      return raw.lineIds.map(String).filter(Boolean);
    }
  }
  return [];
}

const WHOLE_CHECK_MANAGER_OPS: ManagerOperationType[] = [
  "VOID_CHECK",
  "MOVE_TABLE",
  "MERGE_TABLES",
  "DISCOUNT",
  "TRANSFER_OUTLET_TABLE",
  "TRANSFER_OUTLET_MERGE",
];

export async function assertNoBlockingManagerRequests(input: {
  organizationId: string;
  ticketId: string;
  lineIds?: string[];
  /** When executing an approved request, ignore that pending row. */
  exceptRequestId?: string;
}): Promise<void> {
  await expireStaleManagerRequestsForOrg(input.organizationId);
  const pending = await prisma.fnbManagerRequest.findMany({
    where: {
      organizationId: input.organizationId,
      ticketId: input.ticketId,
      status: { in: ACTIVE_STATUSES },
      ...(input.exceptRequestId ? { NOT: { id: input.exceptRequestId } } : {}),
    },
    select: { id: true, operationType: true, paramsJson: true },
  });
  if (pending.length === 0) return;

  if (!input.lineIds?.length) {
    throw new ManagerRequestGuardError(
      "Check has pending manager requests",
      409,
      "MANAGER_REQUEST_PENDING",
    );
  }

  const wholeCheck = pending.some((row) =>
    ["VOID_CHECK", "MOVE_TABLE", "MERGE_TABLES", "DISCOUNT"].includes(row.operationType),
  );
  if (wholeCheck) {
    throw new ManagerRequestGuardError(
      "Check has pending manager requests",
      409,
      "MANAGER_REQUEST_PENDING",
    );
  }

  const blocked = new Set<string>();
  for (const row of pending) {
    const ids = affectedLineIdsFromParams(row.paramsJson, row.operationType as ManagerOperationType);
    for (const id of ids) blocked.add(id);
  }
  for (const lineId of input.lineIds) {
    if (blocked.has(lineId)) {
      throw new ManagerRequestGuardError(
        "Line has pending manager request",
        409,
        "MANAGER_REQUEST_LINE_BLOCKED",
      );
    }
  }
}

export async function assertTicketHasNoPendingManagerRequests(
  organizationId: string,
  ticketId: string,
): Promise<void> {
  await assertNoBlockingManagerRequests({ organizationId, ticketId });
}

export async function validateRequestStillExecutable(request: {
  organizationId: string;
  ticketId: string;
  operationType: string;
  paramsJson: Prisma.JsonValue;
  snapshotJson: Prisma.JsonValue | null;
}): Promise<{ stale: boolean; error?: string }> {
  const ticket = await findTicketById(request.ticketId);
  if (!ticket || ticket.organizationId !== request.organizationId) {
    return { stale: true, error: "Ticket not found" };
  }
  if (!["OPEN", "HELD"].includes(ticket.status)) {
    return { stale: true, error: "Ticket is not open" };
  }

  const op = request.operationType as ManagerOperationType;
  const lineIds = affectedLineIdsFromParams(request.paramsJson, op);
  if (lineIds.length === 0 && !WHOLE_CHECK_MANAGER_OPS.includes(op)) {
    return { stale: true, error: "Invalid request params" };
  }

  if (!request.snapshotJson || typeof request.snapshotJson !== "object" || Array.isArray(request.snapshotJson)) {
    return { stale: false };
  }
  const snap = request.snapshotJson as Record<string, unknown>;
  const snapLines = Array.isArray(snap.lines) ? snap.lines : [];
  for (const entry of snapLines) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as { id?: string; kitchenStatus?: string; qty?: number; revision?: number };
    if (!row.id) continue;
    const live = await findTicketLineOnTicket(request.ticketId, row.id);
    if (!live) return { stale: true, error: "Line removed" };
    if (row.kitchenStatus != null && live.kitchenStatus !== row.kitchenStatus) {
      return { stale: true, error: "Line changed" };
    }
    if (row.qty != null && live.qty !== row.qty) {
      return { stale: true, error: "Line qty changed" };
    }
  }

  if (op === "DISCOUNT") {
    const beforeTotal = snap.ticketTotalAzn;
    if (beforeTotal != null && Number(ticket.totalAzn) !== Number(beforeTotal)) {
      // totals may drift from new lines; only stale if discount fields changed unexpectedly
    }
  }

  return { stale: false };
}

export async function assertNewManagerRequestAllowed(input: {
  organizationId: string;
  ticketId: string;
  operationType: ManagerOperationType;
  paramsJson: Prisma.JsonValue;
}): Promise<void> {
  await assertNoBlockingManagerRequests({
    organizationId: input.organizationId,
    ticketId: input.ticketId,
    lineIds: affectedLineIdsFromParams(input.paramsJson, input.operationType),
  });

  const op = input.operationType;
  if (WHOLE_CHECK_MANAGER_OPS.includes(op)) {
    const existingWhole = await prisma.fnbManagerRequest.findFirst({
      where: {
        organizationId: input.organizationId,
        ticketId: input.ticketId,
        status: FnbManagerRequestStatus.PENDING,
        operationType: { in: WHOLE_CHECK_MANAGER_OPS },
      },
    });
    if (existingWhole) {
      throw new ManagerRequestGuardError(
        "Another whole-check request is pending",
        409,
        "MANAGER_REQUEST_CHECK_BLOCKED",
      );
    }
  }
}