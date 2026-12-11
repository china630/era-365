import type { DesktopApi, Snapshot } from "../bindings/types";

const base: Snapshot = {
  version: "0.1.0",
  language: "az",
  phase: "connect",
  orgCode: "",
  baseURL: "",
  errorCode: "",
  retryAfter: "",
  deviceStatus: "",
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
  switches: {
    "payments.bankRefFieldsEnabled": "false",
    "payments.bankSlipReconcileMode": "DAILY_TOTAL",
    "fiscal.cashlessEntryMode": "MANUAL_TENDER",
    "payments.allowedSplitCombos": "ALL",
  },
  outletName: "",
  deviceId: "",
  printers: [],
  journal: [],
};

function scenario(): Partial<Snapshot> {
  const params = new URLSearchParams(window.location.search);
  const name = params.get("scenario") ?? "loggedOut";
  const language = params.get("lang") ?? "az";
  const extra: Partial<Snapshot> = { language };
  if (name === "pendingApproval") return { ...extra, phase: "pending", baseURL: "https://pos.example.test", orgCode: "100" };
  if (name === "cashier") {
    return {
      ...extra,
      phase: "ready",
      baseURL: "https://pos.example.test",
      deviceStatus: "ACTIVE",
      profile: "CASHIER",
      policyAt: "2026-12-11T08:00:00Z",
      printers: [{ id: "p1", name: "Adisyon", kind: "USB", widthMm: 80, codePage: "CP857", host: "", port: 0, status: "ready" }],
      printersReady: 1,
      printersTotal: 1,
      outletName: "Main",
      deviceId: "dev-1",
    };
  }
  if (name === "offline") {
    return { ...extra, phase: "ready", offline: true, outbox: 12, policyAt: "2026-12-11T07:00:00Z", deviceStatus: "ACTIVE" };
  }
  if (name === "waiterKiosk") return { ...extra, phase: "ready", profile: "WAITER_KIOSK", kiosk: true, deviceStatus: "ACTIVE" };
  if (name === "versionMismatch") return { ...extra, phase: "ready", versionMismatch: true, deviceStatus: "ACTIVE" };
  return { ...extra, phase: "connect" };
}

let state: Snapshot = { ...base, ...scenario() };
let testPages = 0;

export function testPageCount() {
  return testPages;
}

export const api: DesktopApi = {
  async getSnapshot() {
    return state;
  },
  async connectOrg(code) {
    if (code === "403") {
      state = { ...state, errorCode: "org_suspended" };
      return;
    }
    if (code === "429") {
      state = { ...state, errorCode: "rate_limited", retryAfter: "15" };
      return;
    }
    state = { ...state, phase: "login", orgCode: code, baseURL: "https://pos.example.test", errorCode: "" };
  },
  async login() {
    state = { ...state, phase: "pending" };
  },
  async endShift() {
    state = { ...state, phase: "login" };
  },
  async beginQuit() {
    state = { ...state, errorCode: "quit_confirmed" };
  },
  async setLanguage(language) {
    state = { ...state, language };
  },
  async setTechnicalMode(technicalMode) {
    state = { ...state, technicalMode };
  },
  async setManualServerURL(url) {
    if (!state.technicalMode) throw new Error("technical_mode_required");
    state = { ...state, baseURL: url };
  },
  async printTestPage() {
    testPages += 1;
    state = { ...state, journal: [...(state.journal ?? []), { code: "print.test", count: 1, message: "test page" }] };
  },
  async retryOutbox() {
    state = { ...state, outbox: 0 };
  },
};
