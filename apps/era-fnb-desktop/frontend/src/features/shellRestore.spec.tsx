import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { DesktopApi, FloorView, Snapshot } from "../bindings/types";
import { ShellScreen } from "./ShellScreen";

const readyBase: Snapshot = {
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

const emptyFloor: FloorView = { halls: [], tables: [], tickets: [], conflicts: [] };

function makeApi(pending: Snapshot, cook: Snapshot) {
  let validated = false;
  let releaseSync!: () => void;
  const syncGate = new Promise<void>((resolve) => {
    releaseSync = resolve;
  });
  const syncStaffSession = vi.fn(async () => {
    await syncGate;
    validated = true;
  });
  const getSnapshot = vi.fn(async () => structuredClone(validated ? cook : pending));
  const api = {
    getSnapshot,
    syncStaffSession,
    getFloor: vi.fn(async () => emptyFloor),
    listKds: vi.fn(async () => []),
    listStaff: vi.fn(async () => []),
    setLanguage: vi.fn(async () => {}),
    connectOrg: vi.fn(async () => {}),
    login: vi.fn(async () => {}),
    endShift: vi.fn(async () => {}),
    staffPinLogin: vi.fn(async () => {}),
    switchWaiterCard: vi.fn(async () => {}),
    bindStaffCard: vi.fn(async () => {}),
    fireUnsentItems: vi.fn(async () => {}),
    getVersion: vi.fn(async () => "0.2.0"),
  } as unknown as DesktopApi;
  return { api, syncStaffSession, releaseSync: () => releaseSync() };
}

describe("ShellScreen staff restore", () => {
  it("hides hall chrome until cook identity is validated", async () => {
    const cook: Snapshot = {
      ...readyBase,
      staffName: "Chef",
      staffRole: "FB_KITCHEN",
      staffRestorePending: false,
    };
    const { api, syncStaffSession, releaseSync } = makeApi(readyBase, cook);
    render(<ShellScreen api={api} />);

    await waitFor(() => {
      expect(screen.queryByText("Восстановление сессии…")).not.toBeNull();
    });
    expect(screen.queryByText("Зал")).toBeNull();
    expect(screen.queryByRole("tab", { name: "Зал" })).toBeNull();

    releaseSync();
    await waitFor(() => {
      expect(screen.queryByText("Восстановление сессии…")).toBeNull();
    });
    expect(screen.queryByRole("tab", { name: "Зал" })).toBeNull();
    expect(syncStaffSession).toHaveBeenCalled();
  });
});