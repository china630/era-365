import { prisma } from "@/lib/prisma";
import type { ManagerOperationType } from "@/lib/manager-operation-types";

export async function notifyManagerRequestCreated(input: {
  organizationId: string;
  outletId: string;
  ticketId: string;
  requestId: string;
  operationType: ManagerOperationType;
  authorStaffRosterId: string;
}): Promise<void> {
  await prisma.fnbWaiterNotification.create({
    data: {
      organizationId: input.organizationId,
      outletId: input.outletId,
      ticketId: input.ticketId,
      lineId: input.requestId,
      kind: "MANAGER_REQUEST",
      recipientStaffRosterId: null,
      payload: {
        requestId: input.requestId,
        operationType: input.operationType,
        authorStaffRosterId: input.authorStaffRosterId,
      },
    },
  });
}

export async function notifyManagerRequestDecision(input: {
  organizationId: string;
  outletId: string;
  ticketId: string;
  requestId: string;
  authorStaffRosterId: string;
  status: "APPROVED" | "REJECTED";
  operationType: ManagerOperationType;
}): Promise<void> {
  await prisma.fnbWaiterNotification.create({
    data: {
      organizationId: input.organizationId,
      outletId: input.outletId,
      ticketId: input.ticketId,
      lineId: input.requestId,
      kind: "MANAGER_REQUEST_DECISION",
      recipientStaffRosterId: input.authorStaffRosterId,
      payload: {
        requestId: input.requestId,
        operationType: input.operationType,
        status: input.status,
      },
    },
  });
}