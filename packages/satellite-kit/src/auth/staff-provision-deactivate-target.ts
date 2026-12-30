/** Resolve satellite user row for workforce DEACTIVATE (stale satelliteUserId after PK migration). */
export async function resolveStaffUserForWorkforceDeactivate(
  prisma: {
    user: {
      findFirst(args: {
        where: { id: string; organizationId: string };
        select: { id: true };
      }): Promise<{ id: string } | null>;
      findMany(args: {
        where: { organizationId: string; cpEmploymentId: string };
        select: { id: true };
        take: number;
      }): Promise<Array<{ id: string }>>;
    };
  },
  args: {
    satelliteUserId?: string | null;
    cpEmploymentId: string;
    organizationId: string;
  },
): Promise<{ id: string } | null> {
  const organizationId = args.organizationId.trim();
  const satelliteUserId = args.satelliteUserId?.trim();
  if (satelliteUserId) {
    const byId = await prisma.user.findFirst({
      where: { id: satelliteUserId, organizationId },
      select: { id: true },
    });
    if (byId) return byId;
  }
  const cpEmploymentId = args.cpEmploymentId.trim();
  if (!cpEmploymentId) return null;
  const matches = await prisma.user.findMany({
    where: { organizationId, cpEmploymentId },
    select: { id: true },
    take: 2,
  });
  if (matches.length === 0) return null;
  if (matches.length > 1) {
    throw new StaffProvisionDeactivateAmbiguousError(cpEmploymentId);
  }
  return matches[0]!;
}

export class StaffProvisionDeactivateAmbiguousError extends Error {
  readonly cpEmploymentId: string;
  constructor(cpEmploymentId: string) {
    super(`Multiple users for cpEmploymentId=${cpEmploymentId}`);
    this.name = "StaffProvisionDeactivateAmbiguousError";
    this.cpEmploymentId = cpEmploymentId;
  }
}