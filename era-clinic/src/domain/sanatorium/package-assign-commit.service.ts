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
  clampSaxlaStartNotInPast,
  formatSaxlaHm,
  parseSaxlaHm,
  saxlaRememberAndSearchClock,
  type SaxlaHm,
} from "@/domain/planning/saxla-start-hm";
import type { CabinScanBag } from "@/lib/treatment-planner.service";
import { bakuHourMinute } from "@/lib/baku-day";
import {
  adjustPackageAssign,
  applyPreferredMasseurs,
  assignPackageMenuLines,
  reconcilePackageAssignCard,
  rememberedSaxlaStartHm,
  resolvePackageStart,
  type AssignLineInput,
  type MasseurUnmoved,
} from "@/domain/sanatorium/package-assign.service";
import { resolvePackageAssignSeatingBudgetMs } from "@/domain/sanatorium/package-assign-seating-budget";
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

async function resolveCourseSearchHmForBag(
  episodeId: string,
  assigned: Awaited<ReturnType<typeof assignPackageMenuLines>> | null,
  startAt: Date | null,
  input: PackageAssignCommitInput,
): Promise<CabinScanBag["courseSearchHm"]> {
  if (assigned?.rememberedStartHm) {
    const remembered = parseSaxlaHm(assigned.rememberedStartHm);
    if (remembered) return remembered;
  }
  const priorHm = await rememberedSaxlaStartHm(episodeId);
  let rawExplicit: Date | null = null;
  let chosenHm: SaxlaHm | null = null;
  if (input.startOn && input.startHm) {
    chosenHm = parseSaxlaHm(input.startHm);
    if (chosenHm) {
      rawExplicit = parseBakuDateTime(input.startOn, formatSaxlaHm(chosenHm));
    }
  }
  const now = new Date();
  const explicitStart = rawExplicit ? clampSaxlaStartNotInPast(rawExplicit, now) : null;
  const startAtResolved =
    startAt ?? explicitStart ?? (await resolvePackageStart(episodeId, null));
  return saxlaRememberAndSearchClock({
    rawExplicit,
    chosenHm,
    priorHm,
    startAt: startAtResolved,
  }).rememberedHm;
}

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
  startMinute?: number;
  startHm?: string;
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
    const startAt = (() => {
      if (!input.startOn) return null;
      const hm =
        (input.startHm ? parseSaxlaHm(input.startHm) : null) ??
        (input.startHour != null
          ? { hour: input.startHour, minute: input.startMinute === 30 ? 30 : 0 }
          : null);
      if (!hm) return null;
      const raw = parseBakuDateTime(input.startOn, formatSaxlaHm(hm));
      return clampSaxlaStartNotInPast(raw, new Date());
    })();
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
    const seatingBudgetMs =
      assigned?.seatingBudgetMs ?? (await resolvePackageAssignSeatingBudgetMs());
    const seatingDeadlineMs = assigned?.seatingDeadlineMs ?? Date.now() + seatingBudgetMs;
    const courseSearchHm = await resolveCourseSearchHmForBag(episodeId, assigned, startAt, input);
    const courseBagFields = courseSearchHm ? { courseSearchHm } : {};
    const sharedSeatBag =
      assigned && assigned.seatingDeadlineMs != null
        ? {
            deadlineMs: assigned.seatingDeadlineMs,
            seatingBudgetMs: assigned.seatingBudgetMs ?? seatingBudgetMs,
            ...courseBagFields,
            ...(assigned.seatingContinued ? { seatingContinued: true as const } : {}),
          }
        : {
            deadlineMs: seatingDeadlineMs,
            seatingBudgetMs,
            ...courseBagFields,
          };
    if (prefs.length > 0) {
      const applied = await applyPreferredMasseurs(episodeId, prefs, {
        confirmedByUserId: actorUserId,
        startAt,
        deadlineMs: seatingDeadlineMs,
        cabinBag: sharedSeatBag,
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
    const sharedCabinBag =
      assigned && assigned.seatingDeadlineMs != null && assigned.seatingBudgetMs != null
        ? {
            deadlineMs: assigned.seatingDeadlineMs,
            seatingBudgetMs: assigned.seatingBudgetMs,
            ...courseBagFields,
            ...(assigned.seatingContinued ? { seatingContinued: true as const } : {}),
          }
        : extraLines.length > 0 || prefs.length > 0
          ? sharedSeatBag
          : undefined;
    const extras =
      extraLines.length > 0
        ? await prescribeExtras(episodeId, extraLines, actorUserId, innerOverride, startAt, {
            cabinBag: sharedCabinBag,
          })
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
    let rememberedStartHm = assigned?.rememberedStartHm ?? null;
    let searchStartHm = assigned?.searchStartHm ?? null;
    if (searchHour == null && (extraLines.length > 0 || prefs.length > 0)) {
      const resolved = await resolvePackageStart(episodeId, startAt);
      const hm = bakuHourMinute(resolved) as SaxlaHm;
      searchHour = hm.hour;
      searchStartHm = formatSaxlaHm(hm);
      if (rememberedHour == null) {
        if (startAt != null && !Number.isNaN(startAt.getTime())) {
          const startHm = bakuHourMinute(startAt) as SaxlaHm;
          rememberedHour = startHm.hour;
          rememberedStartHm = formatSaxlaHm(startHm);
        } else {
          const remembered = await rememberedSaxlaStartHm(episodeId);
          if (remembered) {
            rememberedHour = remembered.hour;
            rememberedStartHm = formatSaxlaHm(remembered);
          }
        }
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
      rememberedStartHm,
      searchStartHm,
      seatMisses: assigned?.seatMisses,
      softWarn: assigned?.softWarn ?? null,
      extras,
      ...(assigned?.seatingContinued ? { seatingContinued: true as const } : {}),
      ...(assigned?.seatingBudgetMs != null ? { seatingBudgetMs: assigned.seatingBudgetMs } : {}),
    };
  });
}
