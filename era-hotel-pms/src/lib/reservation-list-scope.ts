/** Who the regular reservation list includes. Default is every room stay. */
export type ReservationListScope = 'all' | 'individual' | 'group';

export function reservationListScope(
  value: string | null | undefined,
): ReservationListScope {
  if (value === 'individual' || value === 'group') return value;
  return 'all';
}

export function groupStayLabel(
  group: { code?: string | null; name?: string | null } | null | undefined,
): string {
  const code = group?.code?.trim() ?? '';
  const name = group?.name?.trim() ?? '';
  if (code && name && name.toLowerCase() !== code.toLowerCase()) return `${code} · ${name}`;
  return code || name;
}

/** Deep link into the dedicated group list, filtered to this booking. */
export function groupReservationsHref(group: {
  id?: string | null;
  code?: string | null;
  name?: string | null;
}): string {
  const needle = (group.code || group.name || group.id || '').trim();
  return `/fo/groups?q=${encodeURIComponent(needle)}`;
}
