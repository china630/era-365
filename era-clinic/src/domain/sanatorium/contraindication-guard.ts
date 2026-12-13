import { prisma } from "@/lib/prisma";

/**
 * One predicate for "this coarse body part is contraindicated on the episode".
 * The autoplanner used it to skip or substitute. Manual assign uses the same
 * match and refuses. FULL_BODY blocks only a FULL_BODY part, not every local zone.
 */
export function procedureBodyPartBlocked(
  bodyPart: string | null | undefined,
  blocked: ReadonlySet<string>,
): boolean {
  if (!bodyPart) return false;
  const code = bodyPart.trim().toUpperCase();
  if (!code) return false;
  if (blocked.has(code)) return true;
  for (const part of blocked) {
    if (part.trim().toUpperCase() === code) return true;
  }
  return false;
}

/** Coarse parts on the procedure type or on any selected site that the episode blocks. */
export function contraindicatedBodyParts(input: {
  typeBodyPart?: string | null;
  siteCoarse?: ReadonlyArray<readonly string[]>;
  blocked: ReadonlySet<string>;
}): string[] {
  const hits: string[] = [];
  const add = (part: string | null | undefined) => {
    if (!procedureBodyPartBlocked(part, input.blocked)) return;
    const code = part!.trim().toUpperCase();
    if (!hits.includes(code)) hits.push(code);
  };
  add(input.typeBodyPart);
  for (const coarse of input.siteCoarse ?? []) {
    for (const part of coarse) add(part);
  }
  return hits;
}

export async function loadEpisodeBlockedBodyParts(episodeId: string): Promise<Set<string>> {
  const rows = await prisma.patientContraindication.findMany({
    where: { episodeId },
    select: { bodyPart: true },
  });
  const blocked = new Set<string>();
  for (const row of rows) {
    const code = row.bodyPart.trim().toUpperCase();
    if (code) blocked.add(code);
  }
  return blocked;
}
