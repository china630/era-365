import { prisma } from "@/lib/prisma";
import { capsByBlock, type BlockCapSource } from "@/domain/sanatorium/daily-package-cap";
import { capBlockOfQuota } from "@/domain/sanatorium/package-assign-quota";
import { parseEntitlementSnapshot } from "@/domain/sanatorium/program-template-admin";

export type EpisodeDailyCaps = {
  caps: Map<string, number | null>;
  /** DAILY_RATE unit cap per Baku day (sessions), keyed by block code. */
  useCaps: Map<string, number | null>;
  /**
   * Procedure SKU → package blocks from the course snapshot (template if no snapshot).
   * Block codes are unique and sorted ascending.
   */
  blocksByProcedure: Map<string, string[]>;
};

/**
 * SKU → blocks for daily-cap attribution.
 * A present snapshot wins, including an empty member list.
 * Memberships are sorted by blockCode, then procedureCode.
 */
export function membershipsByProcedure(input: {
  entitlementSnapshot: unknown;
  templateMembers: Array<{ blockCode: string; procedureCode: string }>;
}): Map<string, string[]> {
  const snap = parseEntitlementSnapshot(input.entitlementSnapshot);
  const rows = [...(snap ? snap.members : input.templateMembers)].sort((a, b) => {
    const byBlock = a.blockCode.trim().localeCompare(b.blockCode.trim());
    if (byBlock !== 0) return byBlock;
    return a.procedureCode.trim().localeCompare(b.procedureCode.trim());
  });
  const map = new Map<string, string[]>();
  for (const member of rows) {
    const sku = member.procedureCode.trim();
    const block = member.blockCode.trim();
    if (!sku || !block) continue;
    const list = map.get(sku) ?? [];
    if (!list.includes(block)) list.push(block);
    map.set(sku, list);
  }
  return map;
}

type CapRow = BlockCapSource & { dailyUseCap?: number | null };

export async function loadEpisodeDailyCaps(episodeId: string): Promise<EpisodeDailyCaps> {
  const episode = await prisma.clinicalEpisode.findUnique({
    where: { id: episodeId },
    select: {
      programInstance: {
        select: {
          entitlementSnapshot: true,
          template: {
            select: {
              procedures: {
                select: {
                  procedureCode: true,
                  kind: true,
                  dailyDistinctCap: true,
                  dailyUseCap: true,
                },
              },
              blockMembers: {
                select: { blockCode: true, procedureCode: true },
                orderBy: [{ blockCode: "asc" }, { procedureCode: "asc" }],
              },
            },
          },
        },
      },
    },
  });
  const templateRows: CapRow[] = episode?.programInstance?.template?.procedures ?? [];
  const snap = parseEntitlementSnapshot(episode?.programInstance?.entitlementSnapshot);
  const snapRows: CapRow[] = (snap?.procedures ?? []).map((row) => ({
    procedureCode: row.procedureCode,
    kind: row.kind,
    dailyDistinctCap: row.dailyDistinctCap,
    dailyUseCap: row.dailyUseCap,
  }));
  const byCode = new Map<string, CapRow>();
  for (const row of templateRows) byCode.set(row.procedureCode, row);
  for (const row of snapRows) {
    const prior = byCode.get(row.procedureCode);
    byCode.set(row.procedureCode, {
      procedureCode: row.procedureCode,
      kind: row.kind ?? prior?.kind,
      dailyDistinctCap: row.dailyDistinctCap ?? prior?.dailyDistinctCap,
      dailyUseCap: row.dailyUseCap ?? prior?.dailyUseCap ?? null,
    });
  }
  const blocksByProcedure = membershipsByProcedure({
    entitlementSnapshot: episode?.programInstance?.entitlementSnapshot,
    templateMembers: episode?.programInstance?.template?.blockMembers ?? [],
  });
  const useCaps = new Map<string, number | null>();
  for (const row of byCode.values()) {
    useCaps.set(
      row.procedureCode,
      row.dailyUseCap != null && Number.isFinite(Number(row.dailyUseCap))
        ? Math.max(1, Math.floor(Number(row.dailyUseCap)))
        : null,
    );
  }
  return {
    caps: capsByBlock([...byCode.values()]),
    useCaps,
    blocksByProcedure,
  };
}

/**
 * Package lines spend their block's daily cap.
 * A bath or paraffin substitute spends the target SKU's native block
 * (`dailyDistinctCap` and `dailyUseCap`). Quota remaining is unchanged.
 * A paid extra does not spend a block cap, even when its SKU is also on the package.
 * The same procedure code still cannot repeat that day.
 */
export function quotaForGuestDay(
  loaded: EpisodeDailyCaps | null,
  input: { inPackage: boolean; packageQuotaCode?: string | null; procedureCode: string },
): {
  quotaKey: string;
  dailyCap: number | null;
  dailyUseCap: number | null;
  shareGuestDayCap: boolean;
} {
  if (!loaded || !input.inPackage) {
    return {
      quotaKey: input.procedureCode,
      dailyCap: null,
      dailyUseCap: null,
      shareGuestDayCap: false,
    };
  }
  const cap = dailyCapForQuota(loaded, input.packageQuotaCode, input.procedureCode);
  return {
    quotaKey: cap.quotaKey,
    dailyCap: cap.dailyCap,
    dailyUseCap: cap.dailyUseCap,
    shareGuestDayCap: false,
  };
}

export function dailyCapForQuota(
  loaded: EpisodeDailyCaps,
  packageQuotaCode: string | null | undefined,
  procedureCode: string,
): { quotaKey: string; dailyCap: number | null; dailyUseCap: number | null } {
  const quota = (packageQuotaCode || procedureCode).trim();
  const block = capBlockOfQuota(quota, loaded.blocksByProcedure, procedureCode);
  if (!block) {
    return { quotaKey: procedureCode, dailyCap: null, dailyUseCap: null };
  }
  const dailyCap = loaded.caps.has(block) ? (loaded.caps.get(block) ?? null) : null;
  const dailyUseCap = loaded.useCaps.has(block) ? (loaded.useCaps.get(block) ?? null) : null;
  return { quotaKey: block, dailyCap, dailyUseCap };
}
