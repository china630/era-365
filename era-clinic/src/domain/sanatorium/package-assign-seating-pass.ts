import {
  placeConfirmedProcedures,
  type CabinScanBag,
  type PlaceConfirmedResult,
} from "@/lib/treatment-planner.service";
import { mergePlacedLaterWarnings } from "@/lib/placed-later-warnings";

type PlaceOpts = NonNullable<Parameters<typeof placeConfirmedProcedures>[1]>;

/**
 * Seats within one shared wall-clock deadline on `cabinBag.deadlineMs`.
 * Retries only timeout (`hitAttemptCap`) misses while time remains and each pass placed at least one row.
 */
export async function placeConfirmedWithinSeatingBudget(
  orderIds: string[],
  opts: PlaceOpts & { cabinBag: CabinScanBag },
): Promise<PlaceConfirmedResult & { seatingContinued: boolean }> {
  if (orderIds.length === 0) {
    return { placed: 0, placedIds: [], missingCabinNames: [], failures: [], seatingContinued: false };
  }
  const deadlineMs = opts.cabinBag.deadlineMs;
  let pending = [...orderIds];
  const placedIds: string[] = [];
  const finalFailures: PlaceConfirmedResult["failures"] = [];
  const timeoutById = new Map<string, PlaceConfirmedResult["failures"][number]>();
  const laterWarnings: NonNullable<PlaceConfirmedResult["placedLaterWarnings"]> = [];
  let seatingContinued = false;
  let passes = 0;

  while (pending.length > 0 && deadlineMs != null && Number.isFinite(deadlineMs) && Date.now() < deadlineMs) {
    const before = placedIds.length;
    if (passes > 0) seatingContinued = true;
    passes += 1;
    const result = await placeConfirmedProcedures(pending, {
      ...opts,
      deadlineMs,
      cabinBag: opts.cabinBag,
    });
    for (const id of result.placedIds) {
      if (!placedIds.includes(id)) placedIds.push(id);
    }
    if (result.placedLaterWarnings?.length) {
      laterWarnings.push(...result.placedLaterWarnings);
    }
    const retry: string[] = [];
    for (const row of result.failures) {
      if (row.hitAttemptCap) {
        timeoutById.set(row.orderId, row);
        retry.push(row.orderId);
        continue;
      }
      finalFailures.push(row);
    }
    pending = retry.filter((id) => !placedIds.includes(id));
    if (pending.length === 0) break;
    if (placedIds.length === before) break;
    if (Date.now() >= deadlineMs) break;
  }

  for (const id of pending) {
    finalFailures.push(
      timeoutById.get(id) ?? {
        orderId: id,
        procedureCode: "",
        procedureName: "",
        reason: "no_slot",
        hitAttemptCap: true,
      },
    );
  }

  const placedLaterWarnings = mergePlacedLaterWarnings(laterWarnings);
  return {
    placed: placedIds.length,
    placedIds,
    missingCabinNames: [],
    failures: finalFailures,
    seatingContinued,
    ...(placedLaterWarnings.length > 0 ? { placedLaterWarnings } : {}),
  };
}