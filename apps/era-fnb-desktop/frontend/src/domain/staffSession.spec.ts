import { describe, expect, it } from "vitest";
import type { Snapshot } from "../bindings/types";
import { blocksCashierChrome, isKitchenUser, staffRestorePending, staffSessionReady } from "./staffSession";

const base: Snapshot = {
  version: "0.2.0",
  language: "ru",
  phase: "ready",
  orgCode: "o",
  baseURL: "http://x",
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
  deviceId: "d1",
};

describe("staffSession", () => {
  it("treats restart bootstrap as pending until staff name is known", () => {
    const pending = { ...base, baseURL: "http://x", staffRestorePending: true, staffName: "" };
    expect(staffRestorePending(pending)).toBe(true);
    expect(staffSessionReady(pending)).toBe(false);
    expect(blocksCashierChrome(pending)).toBe(true);
  });

  it("blocks cashier chrome for restored cook even when profile is still CASHIER", () => {
    const cook = { ...base, staffName: "Chef", staffRole: "FB_KITCHEN", staffRestorePending: false };
    expect(isKitchenUser(cook)).toBe(true);
    expect(blocksCashierChrome(cook)).toBe(true);
    expect(staffSessionReady(cook)).toBe(true);
  });

  it("allows waiter ops after identity is restored", () => {
    const waiter = {
      ...base,
      staffName: "Ali",
      staffRole: "FB_WAITER",
      staffRestorePending: false,
    };
    expect(staffSessionReady(waiter)).toBe(true);
    expect(blocksCashierChrome(waiter)).toBe(false);
  });
});