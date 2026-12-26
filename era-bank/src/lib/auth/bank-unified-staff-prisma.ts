import { prisma } from "@/lib/prisma";

type OpsRow = Awaited<
  ReturnType<typeof prisma.opsUser.findFirst<{ include: { opsRole: true } }>>
>;

function mapOpsUser(row: NonNullable<OpsRow>) {
  return {
    id: row.id,
    login: row.username,
    email: null as string | null,
    phone: null as string | null,
    fullName: row.fullName,
    passwordHash: row.passwordHash ?? "",
    status: row.status,
    organizationId: row.organizationId,
    sessionVersion: row.sessionVersion,
    controlPlaneUserId: row.controlPlaneUserId,
    role: { code: row.opsRole.code },
  };
}

/**
 * Prisma shim so authenticateUnifiedIndustryStaffLogin can target OpsUser.
 */
export const bankUnifiedStaffPrisma = {
  user: {
    async findFirst(args: {
      where: {
        organizationId: string;
        OR: Array<
          | { controlPlaneUserId: string }
          | { id: string }
          | { email: string }
          | { login: string }
          | { phone: string }
        >;
      };
      include: { role: true };
    }) {
      const or = args.where.OR.map((clause) => {
        if ("controlPlaneUserId" in clause) {
          return { controlPlaneUserId: clause.controlPlaneUserId };
        }
        if ("id" in clause) {
          return { id: clause.id };
        }
        if ("login" in clause) {
          return { username: clause.login };
        }
        if ("phone" in clause) {
          return { username: clause.phone };
        }
        return { username: clause.email };
      });
      const row = await prisma.opsUser.findFirst({
        where: { organizationId: args.where.organizationId, OR: or },
        include: { opsRole: true },
      });
      return row ? mapOpsUser(row) : null;
    },
    async update(args: {
      where: { id: string };
      data: { sessionVersion?: number; controlPlaneUserId?: string };
      include: { role: true };
    }) {
      const row = await prisma.opsUser.update({
        where: { id: args.where.id },
        data: {
          sessionVersion: args.data.sessionVersion,
          controlPlaneUserId: args.data.controlPlaneUserId,
        },
        include: { opsRole: true },
      });
      return mapOpsUser(row);
    },
  },
};