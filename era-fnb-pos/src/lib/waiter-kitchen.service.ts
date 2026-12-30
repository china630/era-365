import { prisma } from "@/lib/prisma";
export async function listWaiterKitchenLines(input: {
  organizationId: string;
  outletId: string;
  scope: "mine" | "all";
  waiterStaffRosterId: string | null;
  tab: "ready" | "prep" | "active";
  courseNumber?: number | null;
  tableQuery?: string | null;
}) {
  if (input.scope === "mine" && !input.waiterStaffRosterId) {
    return [];
  }
  const statuses =
    input.tab === "ready"
      ? (["DONE"] as const)
      : input.tab === "prep"
        ? (["IN_PREP"] as const)
        : (["FIRED", "IN_PREP", "DONE"] as const);

  const tableCode =
    input.tableQuery?.trim().toLowerCase() ? input.tableQuery.trim() : null;

  const lines = await prisma.ticketLine.findMany({
    where: {
      organizationId: input.organizationId,
      kitchenStatus: { in: [...statuses] },
      servedAt: null,
      ...(input.courseNumber != null && input.courseNumber > 0
        ? { courseNumber: input.courseNumber }
        : {}),
      ticket: {
        outletId: input.outletId,
        status: { in: ["OPEN", "HELD"] },
        ...(input.scope === "mine" && input.waiterStaffRosterId
          ? { waiterStaffRosterId: input.waiterStaffRosterId }
          : {}),
        ...(tableCode
          ? { table: { code: { contains: tableCode, mode: "insensitive" } } }
          : {}),
      },
    },
    include: {
      ticket: { include: { table: true, outlet: true } },
    },
    orderBy: [{ firedAt: "asc" }, { id: "asc" }],
    take: 200,
  });

  return lines.filter((line) => line.kitchenStatus !== "VOID" && line.servedAt == null);
}

export async function markLinesServed(input: {
  organizationId: string;
  outletId: string;
  lineIds: string[];
}) {
  const updated = await prisma.ticketLine.updateMany({
    where: {
      id: { in: input.lineIds },
      organizationId: input.organizationId,
      kitchenStatus: "DONE",
      servedAt: null,
      ticket: { outletId: input.outletId },
    },
    data: { servedAt: new Date() },
  });
  await prisma.fnbWaiterNotification.updateMany({
    where: { organizationId: input.organizationId, lineId: { in: input.lineIds } },
    data: { readAt: new Date() },
  });
  return updated.count;
}