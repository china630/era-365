/**
 * Spec §26 PR7 — new mode default, classic manager session only.
 */
jest.mock("@/lib/pos-ui-mode", () => {
  const actual = jest.requireActual<typeof import("@/lib/pos-ui-mode")>("@/lib/pos-ui-mode");
  return {
    ...actual,
    readManagerSessionClassicEnabled: jest.fn(() => false),
  };
});

import * as posUiMode from "@/lib/pos-ui-mode";
import {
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
    const win = {
      localStorage: mockStorage(),
      sessionStorage: mockStorage(),
      dispatchEvent: () => true,
    };
    (globalThis as { window?: typeof win }).window = win;
    jest.mocked(posUiMode.readManagerSessionClassicEnabled).mockReturnValue(false);
  });

  it("migrates saved classic localStorage to new mode once", () => {
    window.localStorage.setItem(POS_UI_MODE_KEY, "classic");
    expect(readEffectivePosUiMode(false)).toBe("elektra");
    expect(window.localStorage.getItem(POS_UI_MODE_KEY)).toBe("elektra");
    expect(window.localStorage.getItem(POS_UI_MODE_PR7_MIGRATED_KEY)).toBe("1");
  });

  it("allows manager classic only when session flag is set", () => {
    jest.mocked(posUiMode.readManagerSessionClassicEnabled).mockReturnValue(true);
    expect(readEffectivePosUiMode(true)).toBe("classic");
    jest.mocked(posUiMode.readManagerSessionClassicEnabled).mockReturnValue(false);
    expect(readEffectivePosUiMode(true)).toBe("elektra");
  });
});