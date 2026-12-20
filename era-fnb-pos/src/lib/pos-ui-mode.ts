export type PosUiMode = "elektra" | "classic";

export const POS_UI_MODE_KEY = "era.fnb.pos.uiMode";

export function parsePosUiMode(value: string | null | undefined): PosUiMode {
  return value === "classic" ? "classic" : "elektra";
}

export function readPosUiMode(): PosUiMode {
  if (typeof window === "undefined") return "elektra";
  try {
    return parsePosUiMode(window.localStorage.getItem(POS_UI_MODE_KEY));
  } catch {
    return "elektra";
  }
}

export function writePosUiMode(mode: PosUiMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(POS_UI_MODE_KEY, mode);
    window.dispatchEvent(new Event("era-fnb-ui-mode"));
  } catch {
    /* private mode can block storage */
  }
}
