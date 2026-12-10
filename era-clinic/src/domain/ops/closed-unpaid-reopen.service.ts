import { prisma } from "@/lib/prisma";
import { recordClinicAudit } from "@/lib/satellite-audit";

export class ClosedUnpaidReopenError extends Error {
  constructor(
    message: string,
    readonly code: "NOT_FOUND" | "INVALID_STATUS" | "INVALID_TARGET",
    readonly httpStatus: number,
  ) {
    super(message);
  }
}

export type ReopenTarget = "AWAITING" | "PAID";

function parseTarget(raw: string): ReopenTarget {
  if (raw === "AWAITING" || raw === "PENDING_PAY" || raw === "ORDERED") return "AWAITING";
  if (raw === "PAID" || raw === "SCHEDULED") return "PAID";
  throw new ClosedUnpaidReopenError("Unknown reopen target", "INVALID_TARGET", 400);
}

/** CLOSED_UNPAID → awaiting payment, or paid (cash stamp) if the guest pays later. */
export async function reopenClosedUnpaidProcedure(input: {
  id: string;
  target: string;
  userId: string;
}): Promise<{ id: string; status: string }> {
  const target = parseTarget(input.target);
  const order = await prisma.procedureOrder.findUnique({ where: { id: input.id } });
  if (!order) throw new ClosedUnpaidReopenError("Not found", "NOT_FOUND", 404);
  if (order.status !== "CLOSED_UNPAID") {
    throw new ClosedUnpaidReopenError(
      "Only a closed-unpaid procedure can be reopened",
      "INVALID_STATUS",
      409,
    );
  }
  const now = new Date();
  const data =
    target === "PAID"
      ? {
          status: "SCHEDULED" as const,
          paidAt: now,
          paidByUserId: input.userId,
          cancelledAt: null,
          cancelReason: null,
        }
      : {
          status: "PENDING_PAY" as const,
          paidAt: null,
          paidByUserId: null,
          cancelledAt: null,
          cancelReason: null,
        };
  const updated = await prisma.procedureOrder.updateMany({
    where: { id: order.id, status: "CLOSED_UNPAID" },
    data,
  });
  if (updated.count !== 1) {
    throw new ClosedUnpaidReopenError(
      "Only a closed-unpaid procedure can be reopened",
      "INVALID_STATUS",
      409,
    );
  }
  await recordClinicAudit(
    { userId: input.userId },
    "ProcedureOrder",
    order.id,
    "CLOSED_UNPAID_REOPEN",
    { before: { status: "CLOSED_UNPAID" }, after: { status: data.status, target } },
  );
  return { id: order.id, status: data.status };
}

/** CLOSED_UNPAID lab or diagnostic → ORDERED awaiting pay, or paid (settled). */
export async function reopenClosedUnpaidLab(input: {
  id: string;
  target: string;
  userId: string;
}): Promise<{ id: string; status: string }> {
  const target = parseTarget(input.target);
  const order = await prisma.labOrder.findUnique({ where: { id: input.id } });
  if (!order) throw new ClosedUnpaidReopenError("Not found", "NOT_FOUND", 404);
  if (order.status !== "CLOSED_UNPAID") {
    throw new ClosedUnpaidReopenError(
      "Only a closed-unpaid lab can be reopened",
      "INVALID_STATUS",
      409,
    );
  }
  const now = new Date();
  const data =
    target === "PAID"
      ? {
          status: "ORDERED" as const,
          paidAt: now,
          settledAt: now,
          paidByUserId: input.userId,
          cancelledAt: null,
          cancelReason: null,
        }
      : {
          status: "ORDERED" as const,
          paidAt: null,
          settledAt: null,
          paidByUserId: null,
          cancelledAt: null,
          cancelReason: null,
        };
  const updated = await prisma.labOrder.updateMany({
    where: { id: order.id, status: "CLOSED_UNPAID" },
    data,
  });
  if (updated.count !== 1) {
    throw new ClosedUnpaidReopenError(
      "Only a closed-unpaid lab can be reopened",
      "INVALID_STATUS",
      409,
    );
  }
  await recordClinicAudit(
    { userId: input.userId },
    "LabOrder",
    order.id,
    "CLOSED_UNPAID_REOPEN",
    { before: { status: "CLOSED_UNPAID" }, after: { status: data.status, target } },
  );
  return { id: order.id, status: data.status };
}
