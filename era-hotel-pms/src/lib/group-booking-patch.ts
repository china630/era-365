/** Pre-arrival stays a group cancel may touch. In-house and closed stays are not cancelable. */
export const PRE_ARRIVAL_STATUSES = new Set(['OPTION', 'CONFIRMED']);

/** Closed stays are left out of bulk dates and out of cancel. In-house stays stay in the date selection. */
export const GROUP_CLOSED_STATUSES = new Set(['CHECKED_OUT', 'CANCELLED', 'NO_SHOW']);

/** Default ticks for bulk dates: every room that is still open, including in-house. */
export function defaultBulkDateRoomIds(rooms: Array<{ id: string; status: string }>): string[] {
  return rooms.filter((row) => !GROUP_CLOSED_STATUSES.has(row.status)).map((row) => row.id);
}

export function isPreArrivalStatus(status: string): boolean {
  return PRE_ARRIVAL_STATUSES.has(status);
}

export type GroupHeaderBaseline = {
  name: string;
  notes: string;
  agencyId: string;
  companyId: string;
  bookerGuestId: string;
};

export type GroupHeaderPatch = {
  name?: string;
  notes?: string | null;
  agencyId?: string | null;
  companyId?: string | null;
  bookerGuestId?: string | null;
  /** Sent only when the responsible person is cleared, so a name-only save cannot null the booker. */
  booker?: null;
};

/** Fields the group header actually changed. Omitted keys must not be written onto member stays. */
export function groupSharedMetadataPatch(
  baseline: GroupHeaderBaseline,
  current: GroupHeaderBaseline,
): GroupHeaderPatch {
  const patch: GroupHeaderPatch = {};
  const name = current.name.trim();
  if (name !== baseline.name.trim()) patch.name = name;
  const notes = current.notes.trim();
  if (notes !== baseline.notes.trim()) patch.notes = notes.length > 0 ? notes : null;
  if (current.agencyId !== baseline.agencyId) patch.agencyId = current.agencyId || null;
  if (current.companyId !== baseline.companyId) patch.companyId = current.companyId || null;
  if (current.bookerGuestId !== baseline.bookerGuestId) {
    patch.bookerGuestId = current.bookerGuestId || null;
    if (!current.bookerGuestId) patch.booker = null;
  }
  return patch;
}

export type GroupDateBaseline = { checkIn: string; checkOut: string };

export type GroupDatePatch = { checkInDate?: string; checkOutDate?: string };

/** Only the date picker the desk edited. An untouched check-in must not replace per-room arrivals. */
export function groupDatePatch(baseline: GroupDateBaseline, current: GroupDateBaseline): GroupDatePatch {
  const patch: GroupDatePatch = {};
  if (current.checkIn && current.checkIn !== baseline.checkIn) patch.checkInDate = current.checkIn;
  if (current.checkOut && current.checkOut !== baseline.checkOut) patch.checkOutDate = current.checkOut;
  return patch;
}

export function cancelableRoomIds(
  rooms: Array<{ id: string; status: string }>,
  checked: string[],
): string[] {
  const statusById = new Map(rooms.map((row) => [row.id, row.status]));
  return checked.filter((id) => isPreArrivalStatus(statusById.get(id) ?? ''));
}
