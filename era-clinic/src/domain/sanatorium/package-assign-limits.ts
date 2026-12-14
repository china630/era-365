/**
 * One Save is one row per regime, not a bulk import.
 * A Nafta course card stays well under 30 procedure rows plus one extras batch.
 * 40 rejects a runaway client before the episode transaction seats anything.
 * Client-safe: the assign card imports this number for the error text.
 */
export const MAX_PACKAGE_ASSIGN_LINES = 40;

/** Trimmed reason a head doctor must type to assign over a contraindication. */
export const MIN_CONTRAINDICATION_OVERRIDE_REASON = 10;
