import { FnbManagerRequestStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type ManagerRequestTicketHistoryRow = {
  id: string;
  operationType: string;
  status: FnbManagerRequestStatus;
  createdAt: string;
  decidedAt: string | null;
  decisionComment: string | null;
  confirmationMethod: string | null;
  authorStaffRosterId: string;
  authorLabel: string;
  decidedByStaffRosterId: string | null;
  decidedByLabel: string | null;
};

const HISTORY_STATUSES: FnbManagerRequestStatus[] = [
  FnbManagerRequestStatus.APPROVED,
  FnbManagerRequestStatus.REJECTED,
  FnbManagerRequestStatus.WITHDRAWN,
  FnbManagerRequestStatus.STALE,
  FnbManagerRequestStatus.EXPIRED,
];

function rosterDisplayLabel(row: { fullName: string; staffCode: string } | undefined, rosterId: string): string {
  if (!row) return rosterId.slice(0, 8);
  const name = row.fullName?.trim();
  if (name) return name;
  return row.staffCode?.trim() || rosterId.slice(0, 8);
}

/** Period check card §12.3.7 — queue decisions for this ticket (PR4 + PR5). */
export async function listManagerRequestHistoryForTicket(
  organizationId: string,
  ticketId: string,
): Promise<ManagerRequestTicketHistoryRow[]> {
  const rows = await prisma.fnbManagerRequest.findMany({
    where: {
      organizationId,
      ticketId,
      status: { in: HISTORY_STATUSES },
    },
    orderBy: [{ decidedAt: "asc" }, { createdAt: "asc" }],
    take: 100,
    select: {
      id: true,
      operationType: true,
      status: true,
      createdAt: true,
      decidedAt: true,
      decisionComment: true,
      confirmationMethod: true,
      authorStaffRosterId: true,
      decidedByStaffRosterId: true,
    },
  });
  if (rows.length === 0) return [];

  const rosterIds = new Set<string>();
  for (const row of rows) {
    rosterIds.add(row.authorStaffRosterId);
    if (row.decidedByStaffRosterId) rosterIds.add(row.decidedByStaffRosterId);
  }

  const rosters = await prisma.staffRoster.findMany({
    where: { organizationId, id: { in: [...rosterIds] } },
    select: { id: true, fullName: true, staffCode: true },
  });
  const rosterById = new Map(rosters.map((r) => [r.id, r]));

  return rows.map((row) => ({
    id: row.id,
    operationType: row.operationType,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
    decisionComment: row.decisionComment,
    confirmationMethod: row.confirmationMethod,
    authorStaffRosterId: row.authorStaffRosterId,
    authorLabel: rosterDisplayLabel(rosterById.get(row.authorStaffRosterId), row.authorStaffRosterId),
    decidedByStaffRosterId: row.decidedByStaffRosterId,
    decidedByLabel: row.decidedByStaffRosterId
      ? rosterDisplayLabel(rosterById.get(row.decidedByStaffRosterId), row.decidedByStaffRosterId)
      : null,
  }));
}