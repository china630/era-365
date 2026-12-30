import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DesktopApi, Snapshot } from "../bindings/types";
import { nextRestorePollMs } from "./staffRestoreLoop";
import { useStaffRestorePolling } from "./useStaffRestorePolling";

const pending: Snapshot = {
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
};

describe("useStaffRestorePolling", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("backs off between failed sync attempts (stable reload ref)", async () => {
    const syncStaffSession = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          window.setTimeout(() => resolve(), 20);
        }),
    );
    const getSnapshot = vi.fn(async () => structuredClone(pending));
    const reload = vi.fn(async () => {});
    const api = { syncStaffSession, getSnapshot } as unknown as DesktopApi;

    const { rerender } = renderHook(
      ({ snap }) => useStaffRestorePolling(api, snap, reload, async () => {}),
      { initialProps: { snap: pending } },
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(40);
    });
    rerender({ snap: { ...pending } });
    rerender({ snap: { ...pending, staffName: "" } });

    const afterBurst = syncStaffSession.mock.calls.length;
    expect(afterBurst).toBeGreaterThanOrEqual(1);
    expect(afterBurst).toBeLessThanOrEqual(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(syncStaffSession.mock.calls.length).toBe(afterBurst);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(nextRestorePollMs(0));
    });
    expect(syncStaffSession.mock.calls.length).toBeGreaterThan(afterBurst);
  });

  it("manual retry adds one sync; unmount stops the loop", async () => {
    const syncStaffSession = vi.fn(async () => {});
    const getSnapshot = vi.fn(async () => structuredClone(pending));
    const api = { syncStaffSession, getSnapshot } as unknown as DesktopApi;
    let reloadCalls = 0;
    const reload = vi.fn(async () => {
      reloadCalls += 1;
    });

    const { result, unmount } = renderHook(() =>
      useStaffRestorePolling(api, pending, reload, async () => {}),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(nextRestorePollMs(0) + 20);
    });
    const before = syncStaffSession.mock.calls.length;

    await act(async () => {
      void result.current.retryRestore();
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(syncStaffSession.mock.calls.length).toBe(before + 1);

    unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(syncStaffSession.mock.calls.length).toBe(before + 1);
    expect(reloadCalls).toBeGreaterThan(0);
  });

  it("online schedules a sync after the in-flight attempt finishes", async () => {
    const syncStaffSession = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          window.setTimeout(() => resolve(), 30);
        }),
    );
    const getSnapshot = vi.fn(async () => structuredClone(pending));
    const api = { syncStaffSession, getSnapshot } as unknown as DesktopApi;

    renderHook(() => useStaffRestorePolling(api, pending, async () => {}, async () => {}));

    await act(async () => {
      window.dispatchEvent(new Event("online"));
      await vi.advanceTimersByTimeAsync(80);
    });

    await waitFor(() => {
      expect(syncStaffSession.mock.calls.length).toBeGreaterThanOrEqual(2);
    });
  });
});