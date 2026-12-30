import { prisma } from "@/lib/prisma";

export function fnbOpsCodeFromCommercialCode(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  if (trimmed.startsWith("FNB-")) return trimmed.slice(4);
  return trimmed;
}

export type OutletResolveResult =
  | { ok: true; outletId: string; outletCode: string; via: "ops_code" | "registry_code" }
  | { ok: false; commercialCode: string; opsCode: string; reason: string };

/**
 * Map a control-plane commercial outlet code to the local F&B ops row.
 * Uses the same rule as materialize (strip FNB- prefix) plus optional
 * `commercialRegistryCode` stamped at upsert time — no ad-hoc alias tables.
 */
export async function resolveFnbOutletForCommercialCode(
  organizationId: string,
  commercialCode: string,
): Promise<OutletResolveResult> {
  const org = organizationId.trim();
  const raw = commercialCode.trim();
  if (!org || !raw) {
    return {
      ok: false,
      commercialCode: raw,
      opsCode: "",
      reason: "MISSING_ORG_OR_CODE",
    };
  }
  const opsCode = fnbOpsCodeFromCommercialCode(raw);
  const byOps = await prisma.outlet.findFirst({
    where: { organizationId: org, code: opsCode },
    select: { id: true, code: true },
  });
  if (byOps) {
    return { ok: true, outletId: byOps.id, outletCode: byOps.code, via: "ops_code" };
  }
  const normalizedRegistry = raw.toUpperCase();
  const byRegistry = await prisma.outlet.findFirst({
    where: {
      organizationId: org,
      commercialRegistryCode: { equals: normalizedRegistry, mode: "insensitive" },
    },
    select: { id: true, code: true },
  });
  if (byRegistry) {
    return {
      ok: true,
      outletId: byRegistry.id,
      outletCode: byRegistry.code,
      via: "registry_code",
    };
  }
  return {
    ok: false,
    commercialCode: raw,
    opsCode,
    reason: "NO_FNB_OUTLET_FOR_COMMERCIAL",
  };
}

/** Resolve F&B ops outlet code (roster/export) to commercial row for orchestrator import. */
export async function reportFnbOpsCodeForOrchestrator(
  organizationId: string,
  fnbOpsCode: string,
): Promise<{ outletCode: string; commercialCodesTried: string[]; matched: boolean }> {
  const code = fnbOpsCode.trim().toUpperCase();
  const outlet = await prisma.outlet.findFirst({
    where: { organizationId, code },
    select: { commercialRegistryCode: true, code: true },
  });
  if (!outlet) {
    return { outletCode: code, commercialCodesTried: [], matched: false };
  }
  const tried = [
    outlet.commercialRegistryCode,
    `FNB-${code}`,
    code,
  ].filter((v): v is string => Boolean(v?.trim()));
  return { outletCode: outlet.code, commercialCodesTried: tried, matched: true };
}