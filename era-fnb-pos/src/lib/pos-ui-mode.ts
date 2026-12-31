export type PosUiMode = "elektra" | "classic";

/** Legacy local key; PR7 migrates saved classic → new once. */
export const POS_UI_MODE_KEY = "era.fnb.pos.uiMode";
export const POS_UI_MODE_PR7_MIGRATED_KEY = "era.fnb.pos.uiMode.pr7Migrated";
/** Manager session-only classic flag (spec §2.4). */
export const POS_MANAGER_CLASSIC_SESSION_KEY = "era.fnb.pos.managerClassicSession";

export function parsePosUiMode(value: string | null | undefined): PosUiMode {
  return value === "classic" ? "classic" : "elektra";
}

function applyPr7LegacyReset(): void {
  if (typeof window === "undefined") return;
  try {
    if (window.localStorage.getItem(POS_UI_MODE_PR7_MIGRATED_KEY) === "1") return;
    if (window.localStorage.getItem(POS_UI_MODE_KEY) === "classic") {
      window.localStorage.setItem(POS_UI_MODE_KEY, "elektra");
    }
    window.localStorage.setItem(POS_UI_MODE_PR7_MIGRATED_KEY, "1");
  } catch {
    /* ignore */
  }
}

export function readManagerSessionClassicEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return sessionStorage.getItem(POS_MANAGER_CLASSIC_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeManagerSessionClassic(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (enabled) sessionStorage.setItem(POS_MANAGER_CLASSIC_SESSION_KEY, "1");
    else sessionStorage.removeItem(POS_MANAGER_CLASSIC_SESSION_KEY);
    window.dispatchEvent(new Event("era-fnb-ui-mode"));
  } catch {
    /* ignore */
  }
}

export function clearManagerSessionClassic(): void {
  writeManagerSessionClassic(false);
}

/** Effective floor UI mode after PR7 rollout rules. */
export function readEffectivePosUiMode(isManager: boolean): PosUiMode {
  applyPr7LegacyReset();
  if (isManager && readManagerSessionClassicEnabled()) return "classic";
  return "elektra";
}

export function readPosUiMode(): PosUiMode {
  return readEffectivePosUiMode(false);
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
