/**
 * Live hotel door for a clinical document.
 * ClinicalEpisode.roomNumber is the source when a course is linked.
 * Visit.roomNumber is only the fallback when that visit has no episode.
 * LabOrder.roomNumber is never read.
 */
export function liveStayRoom(input: {
  episode?: { roomNumber?: string | null } | null;
  hasEpisode?: boolean;
  visitEpisode?: { roomNumber?: string | null } | null;
  visitHasEpisode?: boolean;
  visitRoom?: string | null;
}): string | null {
  if (input.episode || input.hasEpisode) return trimRoom(input.episode?.roomNumber);
  if (input.visitEpisode || input.visitHasEpisode) return trimRoom(input.visitEpisode?.roomNumber);
  return trimRoom(input.visitRoom);
}

function trimRoom(value: string | null | undefined): string | null {
  const room = value?.trim() ?? "";
  return room || null;
}
