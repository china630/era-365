import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/auth/permissions";
import type { FnbPermissionSession } from "@/lib/auth/permission-check";
import { listPrintJobsForSession } from "@/lib/print-job-queue.service";

const STALE_MS = 30_000;

export type PrintQueueStatus = {
  waitingCount: number;
  errorCount: number;
  tone: "normal" | "waiting" | "error";
};

export async function printQueueStatusForSession(input: {
  organizationId: string;
  outletId: string;
  session: FnbPermissionSession | null;
  waiterStaffRosterId?: string | null;
}): Promise<PrintQueueStatus> {
  const jobs = await listPrintJobsForSession({
    organizationId: input.organizationId,
    outletId: input.outletId,
    session: input.session,
    waiterStaffRosterId: input.waiterStaffRosterId,
    unprintedOnly: false,
  });
  const now = Date.now();
  let waitingCount = 0;
  let errorCount = 0;
  const perms = new Set(input.session?.permissions ?? []);
  const isManager =
    perms.has(PERMISSIONS.SCREEN_SALES) || perms.has(PERMISSIONS.SCREEN_ADMIN_SETTINGS);
  const isWaiterOnly =
    !isManager &&
    (perms.has(PERMISSIONS.SCREEN_WAITER_KITCHEN) || perms.has(PERMISSIONS.TICKETS_LINES));

  for (const job of jobs) {
    if (job.status === "FAILED") {
      if (isWaiterOnly && input.waiterStaffRosterId) {
        if (job.ticket?.waiterStaffRosterId !== input.waiterStaffRosterId) continue;
      }
      errorCount += 1;
      continue;
    }
    if (!isManager) continue;
    if (job.status === "QUEUED" || job.status === "PRINTING") {
      const age = now - new Date(job.createdAt).getTime();
      if (age >= STALE_MS) waitingCount += 1;
    }
  }

  let tone: PrintQueueStatus["tone"] = "normal";
  if (errorCount > 0) tone = "error";
  else if (waitingCount > 0) tone = "waiting";

  return { waitingCount, errorCount, tone };
}

export function waiterStaffRosterIdFromSession(
  session: FnbPermissionSession | null,
): string | null {
  if (!session || session.pin !== true) return null;
  const sub = (session as { sub?: string }).sub?.trim();
  return sub || null;
}