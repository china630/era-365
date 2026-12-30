import { Prisma } from "@prisma/client";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isOutletPublicSlugUniqueViolation(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") {
    return false;
  }
  const target = err.meta?.target;
  const hay = Array.isArray(target)
    ? target.map((t) => String(t).toLowerCase()).join(" ")
    : String(target ?? "").toLowerCase();
  return hay.includes("public_slug");
}

export function normalizeOutletPublicSlug(
  raw: string | null | undefined,
): string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || !String(raw).trim()) return null;
  return String(raw).trim().toLowerCase();
}

export function validateOutletPublicSlug(normalized: string | null): string | null {
  if (normalized === null) return null;
  if (normalized.length < 2 || normalized.length > 64 || !SLUG_PATTERN.test(normalized)) {
    throw new Error("INVALID_PUBLIC_SLUG");
  }
  return normalized;
}