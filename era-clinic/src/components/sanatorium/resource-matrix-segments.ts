/** Pure segment builder for ResourceDayMatrix (no UI imports — Jest-safe). */

export type MatrixSegmentSlot = {
  time: string;
  occupied: boolean;
  blocked?: boolean;
  lunch?: boolean;
  outside?: boolean;
  cabinRest?: boolean;
  procedureOrderId?: string;
  /** Type gap minutes when this slot is under an allocation (cabin-rest tooltip). */
  resourceGapMinutes?: number;
};

export type MatrixSegment =
  | { kind: "free"; slot: MatrixSegmentSlot; col: number }
  | { kind: "blocked"; slot: MatrixSegmentSlot; col: number }
  | { kind: "lunch"; slot: MatrixSegmentSlot; col: number }
  | { kind: "outside"; slot: MatrixSegmentSlot; col: number }
  | { kind: "cabin_rest"; slot: MatrixSegmentSlot; col: number; span: number }
  | { kind: "bar"; slot: MatrixSegmentSlot; col: number; span: number };

/** Procedure bar vs cabin-rest tail must not merge into one white paint span. */
export function buildSegments(slots: MatrixSegmentSlot[]): MatrixSegment[] {
  const out: MatrixSegment[] = [];
  let i = 0;
  while (i < slots.length) {
    const slot = slots[i];
    if (slot.lunch) {
      out.push({ kind: "lunch", slot, col: i });
      i += 1;
      continue;
    }
    if (slot.outside) {
      out.push({ kind: "outside", slot, col: i });
      i += 1;
      continue;
    }
    if (slot.blocked && !slot.procedureOrderId) {
      out.push({ kind: "blocked", slot, col: i });
      i += 1;
      continue;
    }
    const occupied = slot.occupied || slot.blocked;
    if (!occupied || !slot.procedureOrderId) {
      out.push({ kind: "free", slot, col: i });
      i += 1;
      continue;
    }
    if (slot.cabinRest) {
      let span = 1;
      while (
        i + span < slots.length &&
        !slots[i + span].lunch &&
        slots[i + span].cabinRest === true &&
        (slots[i + span].occupied || slots[i + span].blocked) &&
        slots[i + span].procedureOrderId === slot.procedureOrderId
      ) {
        span += 1;
      }
      out.push({ kind: "cabin_rest", slot, col: i, span });
      i += span;
      continue;
    }
    let span = 1;
    while (
      i + span < slots.length &&
      !slots[i + span].lunch &&
      !slots[i + span].cabinRest &&
      (slots[i + span].occupied || slots[i + span].blocked) &&
      slots[i + span].procedureOrderId === slot.procedureOrderId
    ) {
      span += 1;
    }
    out.push({ kind: "bar", slot, col: i, span });
    i += span;
  }
  return out;
}
