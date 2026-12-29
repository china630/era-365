import { Prisma } from "@prisma/client";

export const TABLE_DUPLICATE_CODE = "TABLE_DUPLICATE" as const;
export const UNIQUE_VIOLATION_CODE = "UNIQUE_VIOLATION" as const;

function p2002Target(err: Prisma.PrismaClientKnownRequestError): string {
  const target = err.meta?.target;
  if (Array.isArray(target)) return target.join(",");
  return String(target ?? "");
}

export function isPrismaUniqueConstraint(err: unknown): err is Prisma.PrismaClientKnownRequestError {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

export function isPosTableOutletCodeConflict(err: unknown): boolean {
  if (!isPrismaUniqueConstraint(err)) return false;
  const model = err.meta?.modelName;
  if (model !== "PosTable") return false;
  const target = p2002Target(err);
  return target.includes("outlet_id") && target.includes("code");
}