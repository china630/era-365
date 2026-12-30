import type { PrintJobStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PERMISSIONS, type Permission } from "@/lib/auth/permissions";
import type { FnbPermissionSession } from "@/lib/auth/permission-check";

const KITCHEN_TYPES = new Set(["KITCHEN_TICKET", "BAR_TICKET", "KITCHEN_CANCEL", "KITCHEN_MOVE"]);

export async function listPrintJobsForSession(input: {
  organizationId: string;
  outletId: string | null;
  session: FnbPermissionSession | null;
  status?: PrintJobStatus;
  type?: string;
  unprintedOnly?: boolean;
}) {
  const perms = new Set(input.session?.permissions ?? []);
  const isManager = perms.has(PERMISSIONS.SCREEN_SALES) || perms.has(PERMISSIONS.SCREEN_ADMIN_SETTINGS);
  const isKitchen = perms.has(PERMISSIONS.SCREEN_KDS);
  const isWaiter = perms.has(PERMISSIONS.SCREEN_WAITER_KITCHEN) || perms.has(PERMISSIONS.TICKETS_LINES);

  const statusFilter: PrintJobStatus | undefined =
    input.unprintedOnly || input.status === "QUEUED"
      ? "QUEUED"
      : input.status;

  const jobs = await prisma.printJob.findMany({
    where: {
      organizationId: input.organizationId,
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(input.type ? { type: input.type } : {}),
    },
    include: {
      ticket: { include: { table: true, outlet: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 150,
  });

  return jobs.filter((job) => {
    const outletId = job.ticket?.outletId;
    if (input.outletId && outletId && outletId !== input.outletId) return false;
    if (isManager) return true;
    if (isKitchen) return KITCHEN_TYPES.has(job.type);
    if (isWaiter) {
      if (!KITCHEN_TYPES.has(job.type)) return false;
      const label = input.session?.login ?? "";
      return !label || job.ticket?.waiterLabel === label || job.ticket?.openedByName === label;
    }
    if (perms.has(PERMISSIONS.TICKETS_LINES)) {
      return KITCHEN_TYPES.has(job.type);
    }
    return false;
  });
}

export type { Permission };