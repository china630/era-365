export const PAID_PLACEMENT_MODES = ["AUTO", "DAY_MANUAL", "DAY_TIME_MANUAL"] as const;

export type PaidPlacementMode = (typeof PAID_PLACEMENT_MODES)[number];

/** Unknown or missing values stay on the clinic default: full automatic placement. */
export function parsePaidPlacementMode(value: string | null | undefined): PaidPlacementMode {
  if (value === "DAY_MANUAL" || value === "DAY_TIME_MANUAL") return value;
  return "AUTO";
}
