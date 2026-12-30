import { prisma } from "@/lib/prisma";
import { enterRequestTenant } from "@/lib/request-organization";
import {
  defaultCapabilitiesForShape,
  type OutletShapeHint,
} from "@/lib/outlet-capabilities";

export type CommercialOutletSyncInput = {
  organizationId: string;
  code: string;
  name: string;
  status: "ACTIVE" | "SUSPENDED";
};

/** Map control-plane commercial codes (e.g. FNB-XUDMANI) to F&B ops outlet codes (XUDMANI). */
export function fnbOpsCodeFromCommercialCode(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  if (trimmed.startsWith("FNB-")) return trimmed.slice(4);
  return trimmed;
}

function shapeHintForOpsCode(code: string): OutletShapeHint {
  if (code.includes("DISKO") || code.includes("DISC")) return "disco";
  if (code.includes("BUFFET") || code.includes("BUFET")) return "buffet_kitchen";
  if (code.includes("KAFE") || code === "CAFE") return "cafe";
  return "restaurant";
}

/**
 * Idempotent CP → F&B ops row (decision 3A). Does not delete menu or layout.
 */
export async function upsertCommercialOutletInFnb(input: CommercialOutletSyncInput) {
  const organizationId = input.organizationId.trim();
  if (!organizationId) throw new Error("organizationId required");
  const code = fnbOpsCodeFromCommercialCode(input.code);
  if (!code) throw new Error("code required");
  if (code === "RESTAURANT") {
    throw new Error("Outlet code RESTAURANT is retired");
  }

  enterRequestTenant(organizationId);
  const name = input.name.trim() || code;
  const active = input.status === "ACTIVE";
  const shape = shapeHintForOpsCode(code);
  const caps = defaultCapabilitiesForShape(shape);

  const registryCode = input.code.trim().toUpperCase();
  return prisma.outlet.upsert({
    where: { organizationId_code: { organizationId, code } },
    create: {
      organizationId,
      code,
      commercialRegistryCode: registryCode,
      name,
      active,
      capTill: caps.till,
      capTables: caps.tables,
      capBuffetPlanner: caps.buffetPlanner,
      shapeHint: caps.shapeHint,
    },
    update: {
      name,
      active,
      commercialRegistryCode: registryCode,
    },
  });
}

export type CommercialOutletSyncBatchResult = {
  synced: number;
  outlets: Array<{ code: string; id: string }>;
  skipped: Array<{ code: string; reason: string }>;
};

export async function syncCommercialOutletsBatch(
  organizationId: string,
  rows: Array<Omit<CommercialOutletSyncInput, "organizationId">>,
): Promise<CommercialOutletSyncBatchResult> {
  const results: Array<{ code: string; id: string }> = [];
  const skipped: Array<{ code: string; reason: string }> = [];
  for (const row of rows) {
    try {
      const outlet = await upsertCommercialOutletInFnb({ organizationId, ...row });
      results.push({ code: outlet.code, id: outlet.id });
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      skipped.push({ code: row.code, reason });
      if (process.env.NODE_ENV !== "test") {
        console.warn(
          `[commercial-outlet-materialize] skip org=${organizationId} code=${row.code}: ${reason}`,
        );
      }
    }
  }
  return { synced: results.length, outlets: results, skipped };
}