import { withEpisodeWriteLock } from "@/lib/episode-write-lock";
import {
  applyAssignLineGuards,
  assertAssignLineCount,
  assertPackageAssignStart,
} from "@/domain/sanatorium/assign-line-guard";
import type { ContraindicationOverride } from "@/domain/sanatorium/contraindication-override";
import { rethrowAssignGuard } from "@/domain/sanatorium/package-assign.service";
import { parseBakuDateTime } from "@/lib/baku-day";
import {
  adjustPackageAssign,
  applyPreferredMasseurs,
  assignPackageMenuLines,
  reconcilePackageAssignCard,
  rememberedSaxlaHour,
  resolvePackageStart,
  type AssignLineInput,
  type MasseurUnmoved,
} from "@/domain/sanatorium/package-assign.service";
import { bakuHourMinute } from "@/lib/baku-day";
import type { UnplacedPackageLine } from "@/domain/sanatorium/package-assign-seat-settle";
import {
  applyExtraRemovals,
  prescribeExtras,
  type ExtraRemoval,
} from "@/domain/sanatorium/extras-assign.service";

export type PackageAssignAdjustInput = {
  procedureCode: string;
  assignBatchId?: string | null;
  targetActiveQty?: number;
  cancelAllActive?: boolean;
  cancelOrderIds?: string[];
};

export type PackageAssignCommitInput = {
  lines?: AssignLineInput[];
  staffPrefs?: Array<{ procedureCode: string; practitionerId: string | null }>;
  adjust?: PackageAssignAdjustInput[];
  extras?: {
    lines?: AssignLineInput[];
    removals?: ExtraRemoval[];
  };
  startOn?: string;
  startHour?: number;
  bathLayout?: "continue" | "fresh";
  contraindicationOverride?: ContraindicationOverride | null;
};

/**
 * One Save for the assign card: adjust, package lines, masseur prefs, extras.
 * Validations run before writes. Any throw rolls the episode transaction back.
 * Extras run after adjust and package lines so paid-extra preflight sees seats
 * this save freed or filled. It does not skip the quota check.
 */
export async function commitPackageAssign(
  episodeId: string,
  input: PackageAssignCommitInput,
  actorUserId?: string,
) {
  return withEpisodeWriteLock(episodeId, async () => {
    const packageLines = input.lines ?? [];
    const extraLinesEarly = input.extras?.lines ?? [];
    const startAt =
      input.startOn && input.startHour != null
        ? parseBakuDateTime(input.startOn, `${String(input.startHour).padStart(2, "0")}:00`)
        : null;
    const override = input.contraindicationOverride ?? null;
    const innerOverride = override ? { ...override, audit: "skip" as const } : null;
    try {
      assertAssignLineCount(packageLines.length + extraLinesEarly.length);
      if (packageLines.length > 0) await assertPackageAssignStart(episodeId, startAt);
      await applyAssignLineGuards(episodeId, packageLines, override);
      await applyAssignLineGuards(episodeId, extraLinesEarly, override);
    } catch (err) {
      rethrowAssignGuard(err);
    }
    await reconcilePackageAssignCard(episodeId);
    const cancelled: number[] = [];
    for (const row of input.adjust ?? []) {
      const result = await adjustPackageAssign(episodeId, row);
      cancelled.push(result.cancelled);
    }
    const lines = input.lines ?? [];
    const prefs = input.staffPrefs ?? [];
    const assigned =
      lines.length > 0
        ? await assignPackageMenuLines(episodeId, lines, {
            confirmedByUserId: actorUserId,
            startAt,
            bathLayout: input.bathLayout,
            contraindicationOverride: innerOverride,
          })
        : null;
    let unmoved: MasseurUnmoved[] = [];
    const masseurMisses: MasseurUnmoved[] = [];
    if (prefs.length > 0) {
      const applied = await applyPreferredMasseurs(episodeId, prefs, {
        confirmedByUserId: actorUserId,
        startAt,
      });
      unmoved = applied.unmoved;
      masseurMisses.push(
        ...applied.misses.map((row) => ({
          orderId: "",
          procedureCode: row.procedureCode,
          procedureName: row.procedureName,
          ymd: row.ymd,
          reason: row.reason,
        })),
      );
    }
    const extraLines = input.extras?.lines ?? [];
    const removals = input.extras?.removals ?? [];
    if (removals.length > 0) await applyExtraRemovals(episodeId, removals);
    const extras =
      extraLines.length > 0
        ? await prescribeExtras(episodeId, extraLines, actorUserId, innerOverride, startAt)
        : null;
    const unplaced: UnplacedPackageLine[] = assigned?.unplaced ?? [];
    const extraMisses = (extras?.misses ?? []).map((row) => ({
      ymd: row.ymd ?? "",
      procedureCode: row.procedureCode,
      procedureName: row.procedureName,
      reason: row.reason,
    }));
    let rememberedHour = assigned?.rememberedHour ?? null;
    let searchHour = assigned?.searchHour ?? null;
    if (searchHour == null && (extraLines.length > 0 || prefs.length > 0)) {
      const resolved = await resolvePackageStart(episodeId, startAt);
      searchHour = bakuHourMinute(resolved).hour;
      if (rememberedHour == null) {
        rememberedHour =
          startAt != null && !Number.isNaN(startAt.getTime())
            ? bakuHourMinute(startAt).hour
            : await rememberedSaxlaHour(episodeId);
      }
    }
    return {
      cancelled: cancelled.reduce((sum, n) => sum + n, 0),
      placed: assigned?.placed ?? 0,
      orderIds: assigned?.orderIds ?? [],
      misses: [...(assigned?.misses ?? []), ...masseurMisses, ...extraMisses],
      unplaced,
      unmoved,
      rememberedHour,
      searchHour,
      seatMisses: assigned?.seatMisses,
      softWarn: assigned?.softWarn ?? null,
      extras,
      ...(assigned?.seatingContinued ? { seatingContinued: true as const } : {}),
      ...(assigned?.seatingBudgetMs != null ? { seatingBudgetMs: assigned.seatingBudgetMs } : {}),
    };
  });
}
