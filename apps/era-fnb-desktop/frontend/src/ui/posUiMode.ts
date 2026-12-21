export type PosUiMode = "elektra" | "classic";

export const POS_UI_MODE_KEY = "era.fnb.pos.uiMode";

export function parsePosUiMode(value: string | null | undefined): PosUiMode {
  return value === "classic" ? "classic" : "elektra";
}

export function readPosUiMode(): PosUiMode {
  try {
    return parsePosUiMode(window.localStorage.getItem(POS_UI_MODE_KEY));
  } catch {
    return "elektra";
  }
}

export function writePosUiMode(mode: PosUiMode): void {
  try {
    window.localStorage.setItem(POS_UI_MODE_KEY, mode);
    window.dispatchEvent(new Event("era-fnb-ui-mode"));
  } catch {
    /* private mode can block storage */
  }
}

export function elapsedMinutes(openedAt: string | null | undefined, nowMs = Date.now()): number {
  if (!openedAt) return 0;
  const start = Date.parse(openedAt);
  if (!Number.isFinite(start)) return 0;
  return Math.max(0, Math.round((nowMs - start) / 60000));
}

export type ElektraTableTone = "free" | "order" | "precheck" | "awaiting" | "reserved";

export function elektraTableTone(table: { status: string; ticketId: string }, precheck?: boolean): ElektraTableTone {
  if (table.status === "RESERVED") return "reserved";
  if (table.status === "DIRTY" || table.status === "AWAITING") return "awaiting";
  if (precheck || table.status === "PRECHECK") return "precheck";
  if (table.ticketId || table.status === "OCCUPIED") return "order";
  return "free";
}
