import {
  FnbManagerConfirmationMethod,
  FnbManagerRequestStatus,
  type Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { findTicketById } from "@/lib/ticket.service";
import { recordFbAudit } from "@/lib/satellite-audit";
import {
  isManagerOperationType,
  type ManagerOperationType,
} from "@/lib/manager-operation-types";
import {
  assertNewManagerRequestAllowed,
  computeRequestExpiresAt,
  expireStaleManagerRequestsForOrg,
  validateRequestStillExecutable,
} from "@/lib/services/manager-request-guards.service";
import { buildManagerRequestSnapshot } from "@/lib/services/manager-request-snapshot";
import {
  executeManagerRequestOperation,
  ExecuteManagerRequestError,
} from "@/lib/services/execute-manager-request.service";
import { TicketLineOpError } from "@/lib/services/ticket-line-op.service";
import {
  notifyManagerRequestCreated,
  notifyManagerRequestDecision,
} from "@/lib/services/fnb-manager-notification.service";
import { verifyManagerForOperation } from "@/lib/services/manager-verify-for-operation.service";
import { businessDayBounds, currentBusinessDayKey } from "@/lib/business-day";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";

export class ManagerRequestServiceError extends Error {
  readonly httpStatus: number;
  readonly code: string;

  constructor(message: string, httpStatus: number, code: string) {
    super(message);
    this.name = "ManagerRequestServiceError";
    this.httpStatus = httpStatus;
    this.code = code;
  }
}

export async function createManagerRequest(input: {
  organizationId: string;
  authorStaffRosterId: string;
  ticketId: string;
  operationType: ManagerOperationType;
  paramsJson: Prisma.JsonValue;
  reason?: string | null;
  idempotencyKey?: string | null;
}): Promise<{ request: { id: string }; created: boolean }> {
  if (!isManagerOperationType(input.operationType)) {
    throw new ManagerRequestServiceError("Invalid operation", 400, "INVALID_OP");
  }
  if (input.idempotencyKey?.trim()) {
    const existing = await prisma.fnbManagerRequest.findFirst({
      where: {
        organizationId: input.organizationId,
        idempotencyKey: input.idempotencyKey.trim(),
      },
    });
    if (existing) return { request: { id: existing.id }, created: false };
  }

  const ticket = await findTicketById(input.ticketId);
  if (!ticket || ticket.organizationId !== input.organizationId) {
    throw new ManagerRequestServiceError("Ticket not found", 404, "NOT_FOUND");
  }
  if (!["OPEN", "HELD"].includes(ticket.status)) {
    throw new ManagerRequestServiceError("Ticket is not open", 400, "TICKET_CLOSED");
  }

  await assertNewManagerRequestAllowed({
    organizationId: input.organizationId,
    ticketId: ticket.id,
    operationType: input.operationType,
    paramsJson: input.paramsJson,
  });

  const snapshot = await buildManagerRequestSnapshot(ticket);
  const expiresAt = await computeRequestExpiresAt(input.organizationId, ticket.outletId);
  const paramsObj =
    input.paramsJson && typeof input.paramsJson === "object" && !Array.isArray(input.paramsJson)
      ? (input.paramsJson as Record<string, unknown>)
      : {};
  const targetOutletFromParams =
    typeof paramsObj.targetOutletId === "string" ? paramsObj.targetOutletId.trim() : "";

  const row = await prisma.fnbManagerRequest.create({
    data: {
      organizationId: input.organizationId,
      sourceOutletId: ticket.outletId,
      targetOutletId: targetOutletFromParams || ticket.outletId,
      ticketId: ticket.id,
      operationType: input.operationType,
      paramsJson: input.paramsJson,
      snapshotJson: snapshot,
      authorStaffRosterId: input.authorStaffRosterId,
      reason: input.reason?.trim() || null,
      status: FnbManagerRequestStatus.PENDING,
      idempotencyKey: input.idempotencyKey?.trim() || null,
      expiresAt,
      confirmationMethod: FnbManagerConfirmationMethod.QUEUE,
    },
  });

  await notifyManagerRequestCreated({
    organizationId: input.organizationId,
    outletId: ticket.outletId,
    ticketId: ticket.id,
    requestId: row.id,
    operationType: input.operationType,
    authorStaffRosterId: input.authorStaffRosterId,
  });

  return { request: { id: row.id }, created: true };
}

export async function withdrawManagerRequest(input: {
  organizationId: string;
  requestId: string;
  authorStaffRosterId: string;
}) {
  const updated = await prisma.fnbManagerRequest.updateMany({
    where: {
      id: input.requestId,
      organizationId: input.organizationId,
      authorStaffRosterId: input.authorStaffRosterId,
      status: FnbManagerRequestStatus.PENDING,
    },
    data: { status: FnbManagerRequestStatus.WITHDRAWN },
  });
  if (updated.count === 0) {
    throw new ManagerRequestServiceError("Request not found", 404, "NOT_FOUND");
  }
}

export async function decideManagerRequest(input: {
  organizationId: string;
  requestId: string;
  deciderStaffRosterId: string;
  deciderStaffCode: string;
  approve: boolean;
  comment?: string | null;
  managerConfirmation?: { login?: string; pin: string; card?: string } | null;
  auditUserId?: string | null;
}): Promise<{ requestId: string; status: FnbManagerRequestStatus; result?: unknown }> {
  await expireStaleManagerRequestsForOrg(input.organizationId);

  const request = await prisma.fnbManagerRequest.findFirst({
    where: { id: input.requestId, organizationId: input.organizationId },
  });
  if (!request) {
    throw new ManagerRequestServiceError("Request not found", 404, "NOT_FOUND");
  }
  if (request.status !== FnbManagerRequestStatus.PENDING) {
    throw new ManagerRequestServiceError("Request already decided", 409, "REQUEST_ALREADY_DECIDED");
  }
  if (request.expiresAt.getTime() < Date.now()) {
    await prisma.fnbManagerRequest.update({
      where: { id: request.id },
      data: { status: FnbManagerRequestStatus.EXPIRED },
    });
    throw new ManagerRequestServiceError("Request expired", 409, "REQUEST_EXPIRED");
  }

  if (request.authorStaffRosterId === input.deciderStaffRosterId && !input.managerConfirmation) {
    throw new ManagerRequestServiceError("Cannot approve own request", 403, "OWN_REQUEST");
  }

  const op = request.operationType as ManagerOperationType;
  let managerStaffRosterId = input.deciderStaffRosterId;
  let executorStaffCode = input.deciderStaffCode;

  const confPin = input.managerConfirmation?.pin?.trim() ?? "";
  const confLogin = input.managerConfirmation?.login?.trim() ?? "";
  const confCard = input.managerConfirmation?.card?.trim() ?? "";
  if (confPin && (confLogin || confCard)) {
    const verified = await verifyManagerForOperation({
      organizationId: input.organizationId,
      outletId: request.sourceOutletId,
      operationType: op,
      managerLogin: confLogin || undefined,
      managerPin: confPin,
      managerCard: confCard || undefined,
    });
    managerStaffRosterId = verified.staffRosterId;
    executorStaffCode = verified.staffCode;
  }

  if (!input.approve) {
    const comment = input.comment?.trim();
    if (!comment) {
      throw new ManagerRequestServiceError("Comment required", 400, "COMMENT_REQUIRED");
    }
    const rejected = await prisma.fnbManagerRequest.updateMany({
      where: { id: request.id, status: FnbManagerRequestStatus.PENDING },
      data: {
        status: FnbManagerRequestStatus.REJECTED,
        decidedByStaffRosterId: managerStaffRosterId,
        decidedAt: new Date(),
        decisionComment: comment.slice(0, 200),
        confirmationMethod: input.managerConfirmation
          ? FnbManagerConfirmationMethod.PIN_ON_SPOT
          : FnbManagerConfirmationMethod.QUEUE,
      },
    });
    if (rejected.count === 0) {
      throw new ManagerRequestServiceError("Request already decided", 409, "REQUEST_ALREADY_DECIDED");
    }
    await notifyManagerRequestDecision({
      organizationId: input.organizationId,
      outletId: request.sourceOutletId,
      ticketId: request.ticketId,
      requestId: request.id,
      authorStaffRosterId: request.authorStaffRosterId,
      status: "REJECTED",
      operationType: op,
    });
    return { requestId: request.id, status: FnbManagerRequestStatus.REJECTED };
  }

  const valid = await validateRequestStillExecutable({
    organizationId: input.organizationId,
    ticketId: request.ticketId,
    operationType: request.operationType,
    paramsJson: request.paramsJson,
    snapshotJson: request.snapshotJson,
  });
  if (valid.stale) {
    await prisma.fnbManagerRequest.updateMany({
      where: { id: request.id, status: FnbManagerRequestStatus.PENDING },
      data: { status: FnbManagerRequestStatus.STALE },
    });
    throw new ManagerRequestServiceError(valid.error ?? "Request stale", 409, "REQUEST_STALE");
  }

  let result: unknown;
  try {
    result = await prisma.$transaction(
      async (tx) => {
        const locked = await tx.fnbManagerRequest.findFirst({
          where: { id: request.id, status: FnbManagerRequestStatus.PENDING },
        });
        if (!locked) {
          throw new ManagerRequestServiceError("Request already decided", 409, "REQUEST_ALREADY_DECIDED");
        }

        const execResult = await executeManagerRequestOperation({
          organizationId: input.organizationId,
          operationType: op,
          paramsJson: request.paramsJson,
          ticketId: request.ticketId,
          actorStaffCode: executorStaffCode,
          approvedRequestId: request.id,
          tx,
        });

        const claimed = await tx.fnbManagerRequest.updateMany({
          where: { id: request.id, status: FnbManagerRequestStatus.PENDING },
          data: {
            status: FnbManagerRequestStatus.APPROVED,
            decidedByStaffRosterId: managerStaffRosterId,
            decidedAt: new Date(),
            confirmationMethod: input.managerConfirmation
              ? FnbManagerConfirmationMethod.PIN_ON_SPOT
              : FnbManagerConfirmationMethod.QUEUE,
          },
        });
        if (claimed.count === 0) {
          throw new ManagerRequestServiceError("Request already decided", 409, "REQUEST_ALREADY_DECIDED");
        }
        return execResult;
      },
      { maxWait: 10_000, timeout: 120_000 },
    );
  } catch (err) {
    if (err instanceof ManagerRequestServiceError) throw err;
    const fresh = await prisma.fnbManagerRequest.findFirst({
      where: { id: request.id, organizationId: input.organizationId },
      select: { status: true },
    });
    if (fresh && fresh.status !== FnbManagerRequestStatus.PENDING) {
      throw new ManagerRequestServiceError("Request already decided", 409, "REQUEST_ALREADY_DECIDED");
    }
    if (err instanceof ExecuteManagerRequestError) {
      throw new ManagerRequestServiceError(err.message, err.httpStatus, err.code);
    }
    if (err instanceof TicketLineOpError) {
      throw new ManagerRequestServiceError(err.message, err.httpStatus, err.code);
    }
    throw err;
  }

  await notifyManagerRequestDecision({
    organizationId: input.organizationId,
    outletId: request.sourceOutletId,
    ticketId: request.ticketId,
    requestId: request.id,
    authorStaffRosterId: request.authorStaffRosterId,
    status: "APPROVED",
    operationType: op,
  });

  await recordFbAudit(
    { userId: input.auditUserId ?? input.deciderStaffRosterId },
    "FnbManagerRequest",
    request.id,
    "APPROVE_EXECUTE",
    {
      ticketId: request.ticketId,
      operationType: request.operationType,
      authorStaffRosterId: request.authorStaffRosterId,
      decidedByStaffRosterId: managerStaffRosterId,
      confirmingManagerStaffRosterId: managerStaffRosterId,
      confirmationMethod: input.managerConfirmation
        ? FnbManagerConfirmationMethod.PIN_ON_SPOT
        : FnbManagerConfirmationMethod.QUEUE,
      before: request.snapshotJson,
      after: result,
    },
  );

  return { requestId: request.id, status: FnbManagerRequestStatus.APPROVED, result };
}

export async function countPendingManagerRequestsForOutlet(
  organizationId: string,
  outletId: string,
  scope?: { managerView: boolean; authorStaffRosterId?: string | null },
): Promise<number> {
  await expireStaleManagerRequestsForOrg(organizationId);
  return prisma.fnbManagerRequest.count({
    where: {
      organizationId,
      status: FnbManagerRequestStatus.PENDING,
      OR: [{ sourceOutletId: outletId }, { targetOutletId: outletId }],
      ...(scope && !scope.managerView && scope.authorStaffRosterId
        ? { authorStaffRosterId: scope.authorStaffRosterId }
        : {}),
    },
  });
}

export async function listManagerRequests(input: {
  organizationId: string;
  outletId?: string | null;
  tab: "pending" | "approved" | "rejected" | "closed";
  authorStaffRosterId?: string | null;
  managerView: boolean;
  operationType?: string | null;
  waiterStaffRosterId?: string | null;
}) {
  await expireStaleManagerRequestsForOrg(input.organizationId);

  const profile = await getFnbOrgProfile(input.organizationId);
  const dayKey = currentBusinessDayKey(new Date(), profile.businessDayStart);
  const { start, end } = businessDayBounds(dayKey, profile.businessDayStart);

  const statusFilter =
    input.tab === "pending"
      ? [FnbManagerRequestStatus.PENDING]
      : input.tab === "approved"
        ? [FnbManagerRequestStatus.APPROVED]
        : input.tab === "rejected"
          ? [FnbManagerRequestStatus.REJECTED]
          : [
              FnbManagerRequestStatus.WITHDRAWN,
              FnbManagerRequestStatus.STALE,
              FnbManagerRequestStatus.EXPIRED,
            ];

  const createdAt =
    input.tab === "pending"
      ? undefined
      : {
          gte: start,
          lte: end,
        };

  return prisma.fnbManagerRequest.findMany({
    where: {
      organizationId: input.organizationId,
      status: { in: statusFilter },
      ...(input.outletId
        ? {
            OR: [{ sourceOutletId: input.outletId }, { targetOutletId: input.outletId }],
          }
        : {}),
      ...(createdAt ? { createdAt } : {}),
      ...(input.operationType ? { operationType: input.operationType } : {}),
      ...(!input.managerView && input.authorStaffRosterId
        ? { authorStaffRosterId: input.authorStaffRosterId }
        : {}),
      ...(input.waiterStaffRosterId ? { authorStaffRosterId: input.waiterStaffRosterId } : {}),
    },
    orderBy: { createdAt: input.tab === "pending" ? "asc" : "desc" },
    take: 200,
  });
}

export async function getManagerRequest(organizationId: string, requestId: string) {
  await expireStaleManagerRequestsForOrg(organizationId);
  return prisma.fnbManagerRequest.findFirst({
    where: { id: requestId, organizationId },
  });
}

/** Confirm pending request with manager PIN without queue approve UI (21.3.4). */
export async function confirmPendingRequestWithManagerPin(input: {
  organizationId: string;
  requestId: string;
  managerLogin: string;
  managerPin: string;
  deciderStaffCode: string;
  auditUserId?: string | null;
}) {
  const request = await getManagerRequest(input.organizationId, input.requestId);
  if (!request || request.status !== FnbManagerRequestStatus.PENDING) {
    throw new ManagerRequestServiceError("Request not found", 404, "NOT_FOUND");
  }
  const verified = await verifyManagerForOperation({
    organizationId: input.organizationId,
    outletId: request.sourceOutletId,
    operationType: request.operationType as ManagerOperationType,
    managerLogin: input.managerLogin,
    managerPin: input.managerPin,
  });
  return decideManagerRequest({
    organizationId: input.organizationId,
    requestId: input.requestId,
    deciderStaffRosterId: verified.staffRosterId,
    deciderStaffCode: verified.staffCode,
    approve: true,
    managerConfirmation: { login: input.managerLogin, pin: input.managerPin },
    auditUserId: input.auditUserId,
  });
}