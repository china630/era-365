import type { StaffRoster } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type StaffLoginResolveResult =
  | { ok: true; staff: StaffRoster }
  | { ok: false; reason: "NOT_FOUND" | "AMBIGUOUS" | "INACTIVE" };

/** Resolves roster row by org `User.login` (trim, case-insensitive). */
export async function resolveActiveStaffByLogin(
  organizationId: string,
  loginRaw: string,
): Promise<StaffLoginResolveResult> {
  const loginNormalized = loginRaw.trim();
  if (!loginNormalized) return { ok: false, reason: "NOT_FOUND" };
  const users = await prisma.user.findMany({
    where: {
      organizationId,
      status: "ACTIVE",
      login: { equals: loginNormalized, mode: "insensitive" },
    },
    select: { id: true, login: true, cpEmploymentId: true },
  });
  if (users.length === 0) return { ok: false, reason: "NOT_FOUND" };
  if (users.length > 1) return { ok: false, reason: "AMBIGUOUS" };
  const user = users[0]!;
  if (!user.cpEmploymentId?.trim()) return { ok: false, reason: "NOT_FOUND" };
  const staff = await prisma.staffRoster.findFirst({
    where: {
      organizationId,
      cpEmploymentId: user.cpEmploymentId,
      active: true,
    },
  });
  if (!staff) return { ok: false, reason: "NOT_FOUND" };
  if (!staff.active) return { ok: false, reason: "INACTIVE" };
  return { ok: true, staff };
}