import { parseBakuDateTime } from "@/lib/baku-day";
import {
  clampSaxlaStartNotInPast,
  formatSaxlaHm,
  parseSaxlaHm,
  saxlaRememberAndSearchClock,
  type SaxlaHm,
} from "@/domain/planning/saxla-start-hm";
import type { CabinScanBag } from "@/lib/treatment-planner.service";
import {
  rememberedSaxlaStartHm,
  resolvePackageStart,
} from "@/domain/sanatorium/package-assign.service";

export type CourseSearchHmInput = {
  explicitStartAt?: Date | null;
  startOn?: string;
  startHm?: string;
  /** From a package assign Saxla response when bundled in one commit. */
  rememberedStartHm?: string | null;
};

/** Remembered half-hour for later course-day cabin scans (package + extras modals). */
export async function resolveCourseSearchHmForEpisode(
  episodeId: string,
  input: CourseSearchHmInput = {},
): Promise<CabinScanBag["courseSearchHm"]> {
  if (input.rememberedStartHm) {
    const remembered = parseSaxlaHm(input.rememberedStartHm);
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
    input.explicitStartAt ??
    explicitStart ??
    (await resolvePackageStart(episodeId, input.explicitStartAt ?? null));
  return saxlaRememberAndSearchClock({
    rawExplicit,
    chosenHm,
    priorHm,
    startAt: startAtResolved,
  }).rememberedHm;
}