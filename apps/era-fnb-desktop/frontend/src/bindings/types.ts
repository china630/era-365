export type PrinterView = { id: string; name: string; kind: string; widthMm: number; codePage: string; host: string; port: number; status: string };

export type Snapshot = {
  version: string;
  language: string;
  phase: "connect" | "login" | "pending" | "ready";
  orgCode: string;
  baseURL: string;
  errorCode: string;
  retryAfter: string;
  deviceStatus: string;
  statusReason: string;
  profile: string;
  kiosk: boolean;
  technicalMode: boolean;
  offline: boolean;
  outbox: number;
  policyAt: string;
  fiscal: string;
  printersReady: number;
  printersTotal: number;
  apiVersion: string;
  minClientVersion: string;
  versionMismatch: boolean;
  serverOlder: boolean;
  switches: Record<string, string>;
  outletName: string;
  deviceId: string;
  printers?: PrinterView[];
  journal?: { code: string; count: number; message: string }[];
};

export type DesktopApi = {
  getSnapshot: () => Promise<Snapshot>;
  connectOrg: (code: string) => Promise<void>;
  login: (login: string, password: string) => Promise<void>;
  endShift: () => Promise<void>;
  beginQuit: () => Promise<void>;
  setLanguage: (lang: string) => Promise<void>;
  setTechnicalMode: (on: boolean) => Promise<void>;
  setManualServerURL: (url: string) => Promise<void>;
  printTestPage: (name: string, widthMm: number, codePage: string) => Promise<void>;
  retryOutbox: () => Promise<void>;
};
