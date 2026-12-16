import type { Prisma } from "@prisma/client";

/**
 * ProcedureOrder rows that hold a guest Baku day for same_day / seating.
 * Unseated unpaid extras (PENDING_PAY without cabin) and mid-seat PROPOSED
 * extras count the same way package PROPOSED already did — otherwise a second
 * Save stacks placeholders on today.
 *
 * Rows are still loaded for block caps and rest. same_day itself uses
 * `orderOccupiesSameDay`: a PROPOSED hold without a cabin is not a placement
 * (bug 501). Day-series Save still parks leftover stubs so they cannot fill
 * the block cap of a pin on the same Baku day.
 */
export function guestDayOccupancyStatusOr(): Prisma.ProcedureOrderWhereInput[] {
  return [
    {
      status: {
        notIn: ["CANCELLED", "PROPOSED", "PENDING_PAY", "UNPAID_MISSED"],
      },
    },
    { status: "PENDING_PAY" },
    { status: "PROPOSED" },
  ];
}

/**
 * same_day counts a code only where it is actually seated.
 * PROPOSED without a cabin is a hold, not a placement.
 */
export function orderOccupiesSameDay(input: {
  status: string;
  resourceId?: string | null;
}): boolean {
  if (input.status === "PROPOSED" && !input.resourceId) return false;
  return true;
}

/** Ids omitted from guest-day occupancy while seating a pin batch. */
export function occupancyNotInIds(
  seatingOrderIds: string[],
  extraExcludeIds?: string[],
): string[] {
  return [...new Set([...seatingOrderIds, ...(extraExcludeIds ?? [])])];
}
