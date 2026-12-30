/** PIN satellite sessions use roster `StaffRoster.id` as JWT `sub`. */
export function pinSessionRosterId(
  session: { pin?: boolean; sub?: string } | null | undefined,
): string | null {
  if (!session?.pin) return null;
  const id = session.sub?.trim();
  return id || null;
}