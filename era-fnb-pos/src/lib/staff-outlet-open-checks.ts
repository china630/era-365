import { prisma } from "@/lib/prisma";

/** Open tickets at an outlet attributed to this staff member (27.3.6). */
export async function countStaffOpenChecksAtOutlets(
  organizationId: string,
  staff: { staffCode: string; fullName: string },
  outletIds: string[],
): Promise<number> {
  if (outletIds.length === 0) return 0;
  const labels = [staff.fullName.trim(), staff.staffCode.trim()].filter(Boolean);
  if (labels.length === 0) return 0;
  return prisma.ticket.count({
    where: {
      organizationId,
      outletId: { in: outletIds },
      status: "OPEN",
      OR: labels.flatMap((label) => [
        { waiterLabel: label },
        { openedByName: label },
      ]),
    },
  });
}