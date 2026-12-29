import { Prisma } from "@prisma/client";

export const TABLE_DUPLICATE_CODE = "TABLE_DUPLICATE" as const;

export function isPosTableOutletCodeConflict(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (err.code !== "P2002") return false;
  const target = err.meta?.target;
  if (Array.isArray(target)) {
    return target.includes("outlet_id") && target.includes("code");
  }
  return String(target ?? "").includes("outlet_id");
}