/**
 * Spec §26 PR7 — new mode default, classic manager session only.
 */
import {
  POS_MANAGER_CLASSIC_SESSION_KEY,
  POS_UI_MODE_KEY,
  POS_UI_MODE_PR7_MIGRATED_KEY,
  readEffectivePosUiMode,
} from "@/lib/pos-ui-mode";

function mockStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe("FNB-WEB-PR7 UI mode rollout", () => {
  beforeEach(() => {
    const localStorage = mockStorage();
    const sessionStorage = mockStorage();
    const win = {
      localStorage,
      sessionStorage,
      dispatchEvent: () => true,
    };
    (globalThis as { window?: typeof win }).window = win;
    (globalThis as { localStorage?: Storage }).localStorage = localStorage;
    (globalThis as { sessionStorage?: Storage }).sessionStorage = sessionStorage;
  });

  it("migrates saved classic localStorage to new mode once", () => {
    window.localStorage.setItem(POS_UI_MODE_KEY, "classic");
    expect(readEffectivePosUiMode(false)).toBe("elektra");
    expect(window.localStorage.getItem(POS_UI_MODE_KEY)).toBe("elektra");
    expect(window.localStorage.getItem(POS_UI_MODE_PR7_MIGRATED_KEY)).toBe("1");
  });

  it("allows manager classic only when session flag is set", () => {
    window.sessionStorage.setItem(POS_MANAGER_CLASSIC_SESSION_KEY, "1");
    expect(readEffectivePosUiMode(true)).toBe("classic");
    window.sessionStorage.removeItem(POS_MANAGER_CLASSIC_SESSION_KEY);
    expect(readEffectivePosUiMode(true)).toBe("elektra");
  });
});