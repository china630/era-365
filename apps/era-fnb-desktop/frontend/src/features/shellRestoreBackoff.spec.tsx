import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DesktopApi, FloorView, Snapshot } from "../bindings/types";
import { ShellScreen } from "./ShellScreen";
import { nextRestorePollMs } from "../domain/staffRestoreLoop";

const emptyFloor: FloorView = { halls: [], tables: [], tickets: [], conflicts: [] };

function pendingSnap(overrides: Partial<Snapshot> = {}): Snapshot {
  return {
    version: "0.2.0",
    language: "ru",
    phase: "ready",
    orgCode: "org",
    baseURL: "http://test",
    errorCode: "",
    errorDetail: "",
    retryAfter: "",
    deviceStatus: "ACTIVE",
    statusReason: "",
    profile: "CASHIER",
    kiosk: false,
    technicalMode: false,
    offline: false,
    outbox: 0,
    policyAt: "",
    fiscal: "NOT_CONFIGURED",
    printersReady: 0,
    printersTotal: 0,
    apiVersion: "1",
    minClientVersion: "0.1.0",
    versionMismatch: false,
    serverOlder: false,
    switches: {},
    outletName: "Cafe",
    staffName: "",
    staffRole: "",
    staffRestorePending: true,
    deviceId: "dev1",
    ...overrides,
  };
}

function buildFailingRestoreApi() {
  const base = pendingSnap();
  const syncStaffSession = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        window.setTimeout(() => resolve(), 20);
      }),
  );
  const getSnapshot = vi.fn(async () => structuredClone(base));
  const api = {
    getSnapshot,
    syncStaffSession,
    endShift: vi.fn(async () => {}),
    getFloor: vi.fn(async () => emptyFloor),
    listKds: vi.fn(async () => []),
    listStaff: vi.fn(async () => []),
    setLanguage: vi.fn(async () => {}),
    connectOrg: vi.fn(async () => {}),
    login: vi.fn(async () => {}),
    staffPinLogin: vi.fn(async () => {}),
    switchWaiterCard: vi.fn(async () => {}),
    bindStaffCard: vi.fn(async () => {}),
    fireUnsentItems: vi.fn(async () => {}),
    getVersion: vi.fn(async () => "0.2.0"),
  } as unknown as DesktopApi;
  return { api, syncStaffSession, getSnapshot, base };
}

describe("ShellScreen restore backoff (real nextRestorePollMs)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("does not hammer syncStaffSession while pending (waits backoff between attempts)", async () => {
    const { api, syncStaffSession } = buildFailingRestoreApi();
    render(<ShellScreen api={api} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    const afterFirstBurst = syncStaffSession.mock.calls.length;
    expect(afterFirstBurst).toBeGreaterThanOrEqual(1);
    expect(afterFirstBurst).toBeLessThanOrEqual(3);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(syncStaffSession.mock.calls.length).toBeLessThanOrEqual(afterFirstBurst + 1);

    const waitMs = nextRestorePollMs(0);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(waitMs + 50);
    });
    expect(syncStaffSession.mock.calls.length).toBeGreaterThan(afterFirstBurst);
    expect(syncStaffSession.mock.calls.length).toBeLessThan(8);
  });

  it("stops polling after unmount", async () => {
    const { api, syncStaffSession } = buildFailingRestoreApi();
    const { unmount } = render(<ShellScreen api={api} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    const before = syncStaffSession.mock.calls.length;

    unmount();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(syncStaffSession.mock.calls.length).toBe(before);
  });

  it("recovers cook to KDS after sync validates session", async () => {
    let validated = false;
    const base = pendingSnap();
    const syncStaffSession = vi.fn(async () => {
      validated = true;
    });
    const getSnapshot = vi.fn(async () => {
      if (validated) {
        return {
          ...base,
          staffName: "Chef",
          staffRole: "FB_KITCHEN",
          staffRestorePending: false,
        };
      }
      return structuredClone(base);
    });
    const api = {
      ...buildFailingRestoreApi().api,
      getSnapshot,
      syncStaffSession,
    } as unknown as DesktopApi;

    render(<ShellScreen api={api} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });

    await waitFor(() => {
      expect(screen.getByText("Chef")).toBeTruthy();
      expect(screen.queryByRole("tab", { name: "Зал" })).toBeNull();
    });
  });

  it("online event triggers a sync while still pending", async () => {
    const { api, syncStaffSession } = buildFailingRestoreApi();
    render(<ShellScreen api={api} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(25);
    });
    const before = syncStaffSession.mock.calls.length;

    await act(async () => {
      window.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(50);
    });
    await waitFor(() => {
      expect(syncStaffSession.mock.calls.length).toBeGreaterThan(before);
    });
  });
});