import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { DesktopApi, FloorView, Snapshot } from "../bindings/types";
import { ShellScreen } from "./ShellScreen";

vi.mock("../domain/staffRestoreLoop", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../domain/staffRestoreLoop")>();
  return {
    ...actual,
    RESTORE_ACTIONS_DELAY_MS: 0,
    nextRestorePollMs: () => 80,
  };
});

const emptyFloor: FloorView = { halls: [], tables: [], tickets: [], conflicts: [] };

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

function buildApi(opts: { validateOnSync?: boolean }) {
  let validated = false;
  const getSnapshot = vi.fn(async () => {
    if (validated) {
      return {
        ...pending,
        staffName: "Chef",
        staffRole: "FB_KITCHEN",
        staffRestorePending: false,
      };
    }
    return structuredClone(pending);
  });
  const syncStaffSession = vi.fn(async () => {
    if (opts.validateOnSync) validated = true;
  });
  const endShift = vi.fn(async () => {});
  const api = {
    getSnapshot,
    syncStaffSession,
    endShift,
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
  return { api, syncStaffSession, endShift };
}

describe("ShellScreen restore retry", () => {
  it("auto polling restores a cook without flashing cashier hall nav", async () => {
    const { api } = buildApi({ validateOnSync: true });
    render(<ShellScreen api={api} />);

    await waitFor(() => {
      expect(screen.queryByText("Восстановление сессии…")).toBeNull();
      expect(screen.getByText("Chef")).toBeTruthy();
    });
    expect(screen.queryByRole("tab", { name: "Зал" })).toBeNull();
  });

  it("Sign in again calls EndShift while restore is still pending", async () => {
    const { api, endShift } = buildApi({ validateOnSync: false });
    render(<ShellScreen api={api} />);

    const signIn = await screen.findByText("Войти снова");
    fireEvent.click(signIn);

    await waitFor(() => {
      expect(endShift).toHaveBeenCalled();
    });
    expect(api.getSnapshot).toHaveBeenCalled();
  });
});