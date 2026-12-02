/**
 * Live ops / owner "open work" scope: rows on an OPEN care course,
 * or ambulatory rows with no episode yet.
 *
 * Visit / ProcedureOrder relation name is `clinicalEpisode`.
 * LabOrder relation name is `episode` (same FK column clinicalEpisodeId).
 */

export const openEpisodeOrNoneWhere = {
  OR: [
    { clinicalEpisodeId: null },
    { clinicalEpisode: { is: { status: "OPEN" as const } } },
  ],
} as const;

/** LabOrder uses relation `episode`, not `clinicalEpisode`. */
export const openLabEpisodeOrNoneWhere = {
  OR: [
    { clinicalEpisodeId: null },
    { episode: { is: { status: "OPEN" as const } } },
  ],
} as const;
