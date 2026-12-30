import { createHash, randomBytes } from "node:crypto";
import { desktopUsesServerKitchenFire } from "@/lib/kitchen-fire.pure";

export const DESKTOP_API_VERSION = "1";
export const DESKTOP_MIN_CLIENT_VERSION = "0.1.0";
export const DESKTOP_HEARTBEAT_SEC = 30;

export const DESKTOP_PROFILES = ["WAITER_KIOSK", "CASHIER", "MANAGER", "KDS"] as const;
export type DesktopProfile = (typeof DESKTOP_PROFILES)[number];
export type DesktopStatus = "PENDING" | "ACTIVE" | "REVOKED";
export type DesktopPrinterKind = "USB" | "NETWORK" | "SERIAL_STUB";

export type DeviceRow = {
  id: string;
  organizationId: string;
  outletId: string | null;
  installId: string;
  name: string;
  profile: DesktopProfile;
  status: DesktopStatus;
  tokenHash: string | null;
  tokenPending: string | null;
  claimSecretHash: string | null;
  tokenDeliveredAt: Date | null;
  appVersion: string | null;
  hostname: string | null;
  lastSeenAt: Date | null;
  lastError: string | null;
  outboxDepth: number;
  revokedAt: Date | null;
};

export type PrinterRow = {
  id: string;
  organizationId: string;
  outletId: string;
  name: string;
  kind: DesktopPrinterKind;
  widthMm: number;
  codePage: string;
  cutter: boolean;
  drawerPin: number | null;
  host: string | null;
  port: number | null;
  printRelayDeviceId: string | null;
  active: boolean;
};

export type CatalogSnapshot = {
  version: string;
  categories: unknown[];
  halls: unknown[];
  tables: unknown[];
};

export type SettingsSwitches = {
  "payments.bankRefFieldsEnabled": boolean;
  "payments.bankSlipReconcileMode": string;
  "fiscal.cashlessEntryMode": string;
  "payments.allowedSplitCombos": string;
};

export type DesktopResult<T> =
  | { ok: true; body: T }
  | { ok: false; status: number; body: { error: string; code?: string } };

export function hashSecret(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export function newSecret(): string {
  return randomBytes(32).toString("hex");
}

export function publicDevice(row: DeviceRow) {
  return {
    id: row.id,
    outletId: row.outletId,
    name: row.name,
    profile: row.profile,
    status: row.status,
    appVersion: row.appVersion,
    hostname: row.hostname,
    lastSeenAt: row.lastSeenAt?.toISOString() ?? null,
    lastError: row.lastError,
    outboxDepth: row.outboxDepth,
    revokedAt: row.revokedAt?.toISOString() ?? null,
  };
}

export function publicPrinter(row: PrinterRow) {
  return {
    id: row.id,
    outletId: row.outletId,
    name: row.name,
    kind: row.kind,
    widthMm: row.widthMm,
    codePage: row.codePage,
    cutter: row.cutter,
    drawerPin: row.drawerPin,
    host: row.kind === "NETWORK" ? row.host : null,
    port: row.kind === "NETWORK" ? row.port : null,
    printRelayDeviceId: row.printRelayDeviceId,
  };
}

type RegisterInput = {
  organizationId: string;
  installId: string;
  name: string;
  outletId?: string | null;
  hostname?: string | null;
  appVersion?: string | null;
  now: Date;
  outletExists: boolean;
  existing: DeviceRow | null;
  create: (row: DeviceRow) => Promise<DeviceRow>;
  save: (row: DeviceRow) => Promise<DeviceRow>;
};

export async function registerDevice(input: RegisterInput): Promise<DesktopResult<{ deviceId: string; status: DesktopStatus; claimSecret?: string }>> {
  const installId = input.installId.trim();
  const name = input.name.trim();
  if (!installId || !name) {
    return { ok: false, status: 400, body: { error: "installId and name are required" } };
  }
  if (input.outletId && !input.outletExists) {
    return { ok: false, status: 404, body: { error: "Outlet not found" } };
  }
  if (input.existing?.status === "REVOKED") {
    return { ok: false, status: 403, body: { error: "Device revoked", code: "DEVICE_REVOKED" } };
  }
  if (input.existing?.status === "ACTIVE") {
    return { ok: true, body: { deviceId: input.existing.id, status: "ACTIVE" } };
  }
  const claim = newSecret();
  if (input.existing) {
    const saved = await input.save({
      ...input.existing,
      name,
      claimSecretHash: hashSecret(claim),
      appVersion: input.appVersion ?? input.existing.appVersion,
      hostname: input.hostname ?? input.existing.hostname,
      outletId: input.outletId ?? input.existing.outletId,
    });
    return { ok: true, body: { deviceId: saved.id, status: "PENDING", claimSecret: claim } };
  }
  const created = await input.create({
    id: "",
    organizationId: input.organizationId,
    outletId: input.outletId ?? null,
    installId,
    name,
    profile: "CASHIER",
    status: "PENDING",
    tokenHash: null,
    tokenPending: null,
    claimSecretHash: hashSecret(claim),
    tokenDeliveredAt: null,
    appVersion: input.appVersion ?? null,
    hostname: input.hostname ?? null,
    lastSeenAt: null,
    lastError: null,
    outboxDepth: 0,
    revokedAt: null,
  });
  return { ok: true, body: { deviceId: created.id, status: "PENDING", claimSecret: claim } };
}

export async function approveDevice(input: {
  row: DeviceRow | null;
  profile: string;
  outletId: string | null;
  outletExists: boolean;
  now: Date;
  save: (row: DeviceRow) => Promise<DeviceRow>;
}): Promise<DesktopResult<{ device: ReturnType<typeof publicDevice> }>> {
  if (!input.row) return { ok: false, status: 404, body: { error: "Device not found" } };
  if (input.row.status === "REVOKED") {
    return { ok: false, status: 409, body: { error: "Device revoked", code: "DEVICE_REVOKED" } };
  }
  if (!DESKTOP_PROFILES.includes(input.profile as DesktopProfile)) {
    return { ok: false, status: 400, body: { error: "Unknown profile" } };
  }
  if (input.outletId && !input.outletExists) {
    return { ok: false, status: 404, body: { error: "Outlet not found" } };
  }
  const token = `${input.row.organizationId}.${newSecret()}`;
  const saved = await input.save({
    ...input.row,
    status: "ACTIVE",
    profile: input.profile as DesktopProfile,
    outletId: input.outletId ?? input.row.outletId,
    tokenHash: hashSecret(token),
    tokenPending: token,
    tokenDeliveredAt: null,
    revokedAt: null,
  });
  return { ok: true, body: { device: publicDevice(saved) } };
}

export async function revokeDevice(input: {
  row: DeviceRow | null;
  now: Date;
  save: (row: DeviceRow) => Promise<DeviceRow>;
}): Promise<DesktopResult<{ device: ReturnType<typeof publicDevice> }>> {
  if (!input.row) return { ok: false, status: 404, body: { error: "Device not found" } };
  const saved = await input.save({
    ...input.row,
    status: "REVOKED",
    revokedAt: input.now,
    tokenHash: null,
    tokenPending: null,
  });
  return { ok: true, body: { device: publicDevice(saved) } };
}

export async function readRegisterStatus(input: {
  row: DeviceRow | null;
  claim: string;
  save: (row: DeviceRow) => Promise<DeviceRow>;
  now: Date;
}): Promise<DesktopResult<{ status: DesktopStatus; reason?: string; token?: string; profile?: DesktopProfile }>> {
  if (!input.row) return { ok: false, status: 404, body: { error: "Device not found" } };
  if (!input.claim || hashSecret(input.claim) !== input.row.claimSecretHash) {
    return { ok: false, status: 403, body: { error: "Claim rejected" } };
  }
  if (input.row.status === "REVOKED") {
    return { ok: true, body: { status: "REVOKED", reason: "device_revoked" } };
  }
  if (input.row.status !== "ACTIVE" || !input.row.tokenPending) {
    return { ok: true, body: { status: input.row.status, profile: input.row.profile } };
  }
  const token = input.row.tokenPending;
  await input.save({ ...input.row, tokenPending: null, tokenDeliveredAt: input.now });
  return { ok: true, body: { status: "ACTIVE", token, profile: input.row.profile } };
}

export async function heartbeatDevice(input: {
  row: DeviceRow | null;
  appVersion?: string;
  lastError?: string;
  outboxDepth?: number;
  now: Date;
  save: (row: DeviceRow) => Promise<DeviceRow>;
}): Promise<DesktopResult<{ ok: true; status: DesktopStatus }>> {
  if (!input.row || input.row.status === "REVOKED" || !input.row.tokenHash) {
    return { ok: false, status: 401, body: { error: "Device revoked", code: "DEVICE_REVOKED" } };
  }
  await input.save({
    ...input.row,
    appVersion: input.appVersion ?? input.row.appVersion,
    lastError: input.lastError ?? null,
    outboxDepth: input.outboxDepth ?? input.row.outboxDepth,
    lastSeenAt: input.now,
  });
  return { ok: true, body: { ok: true, status: input.row.status } };
}

export function buildPolicy(input: {
  row: DeviceRow;
  outletName: string;
  printers: PrinterRow[];
  switches: SettingsSwitches;
  now: Date;
  fiscalRoute?: string;
  paymentMethods?: { code: string; label: string; fiscalHint: string }[];
  kitchenRoutes?: ReturnType<typeof publicKitchenRoute>[];
  defaultKitchenPrinterId?: string;
  printRelayDeviceId?: string;
}) {
  return {
    apiVersion: DESKTOP_API_VERSION,
    minClientVersion: DESKTOP_MIN_CLIENT_VERSION,
    heartbeatSec: DESKTOP_HEARTBEAT_SEC,
    policyAt: input.now.toISOString(),
    device: publicDevice(input.row),
    outlet: { id: input.row.outletId, name: input.outletName },
    profile: input.row.profile,
    deviceStatus: input.row.status,
    fiscalRoute: input.fiscalRoute?.trim() || "NOT_CONFIGURED",
    printers: input.printers.filter((p) => p.active).map(publicPrinter),
    switches: {
      "payments.bankRefFieldsEnabled": String(input.switches["payments.bankRefFieldsEnabled"]),
      "payments.bankSlipReconcileMode": input.switches["payments.bankSlipReconcileMode"],
      "fiscal.cashlessEntryMode": input.switches["fiscal.cashlessEntryMode"],
      "payments.allowedSplitCombos": input.switches["payments.allowedSplitCombos"],
    },
    paymentMethods: input.paymentMethods ?? [
      { code: "CASH", label: "CASH", fiscalHint: "CASH" },
      { code: "CARD", label: "CARD", fiscalHint: "CARD" },
      { code: "TRANSFER", label: "TRANSFER", fiscalHint: "NONE" },
    ],
    offline: { maxMinutes: 240, maxUnsentAmount: "0" },
    printRoutes: {
      ADISYON: "LOCAL",
      PRECHECK: "LOCAL",
      PAYMENT_RECEIPT: "LOCAL",
      REFUND_SLIP: "LOCAL",
      KITCHEN_TICKET: "NETWORK",
      BAR_TICKET: "NETWORK",
    },
    kitchenRoutes: input.kitchenRoutes ?? [],
    defaultKitchenPrinterId: input.defaultKitchenPrinterId ?? input.printers.find((p) => p.active && p.kind === "NETWORK")?.id ?? "",
    printRelayDeviceId: input.printRelayDeviceId ?? input.printers.find((p) => p.printRelayDeviceId)?.printRelayDeviceId ?? "",
    serverOwnedKitchenPrint: desktopUsesServerKitchenFire(input.row.appVersion),
    updatePublicKey: "",
    kdsWarnMin: 10,
    kdsLateMin: 20,
    printerBinding: null as null | { printerId: string; windowsPrinterName: string },
  };
}

export type KitchenRouteRow = {
  documentType: string;
  station: string | null;
  categoryId: string | null;
  printerId: string;
  copies: number;
  hallId: string | null;
  deviceId: string | null;
};

export function publicKitchenRoute(row: KitchenRouteRow) {
  return {
    documentType: row.documentType,
    station: row.station ?? "",
    categoryId: row.categoryId ?? "",
    printerId: row.printerId,
    copies: row.copies < 1 ? 1 : row.copies,
    hallId: row.hallId ?? "",
    deviceId: row.deviceId ?? "",
  };
}

export function validateKitchenRoute(input: {
  documentType: string;
  printerId: string;
  copies: number;
}): DesktopResult<{ documentType: string; printerId: string; copies: number }> {
  const documentType = input.documentType.trim() || "KITCHEN_TICKET";
  if (documentType !== "KITCHEN_TICKET" && documentType !== "BAR_TICKET") {
    return { ok: false, status: 400, body: { error: "Unknown kitchen document type" } };
  }
  if (!input.printerId.trim()) return { ok: false, status: 400, body: { error: "printerId is required" } };
  const copies = Math.trunc(input.copies);
  if (copies < 1 || copies > 5) return { ok: false, status: 400, body: { error: "copies must be 1 to 5" } };
  return { ok: true, body: { documentType, printerId: input.printerId.trim(), copies } };
}

export function validatePrinter(input: {
  name: string;
  kind: string;
  widthMm: number;
  host?: string | null;
  port?: number | null;
}): DesktopResult<{ kind: DesktopPrinterKind; widthMm: number; host: string | null; port: number | null }> {
  if (!input.name.trim()) return { ok: false, status: 400, body: { error: "Name is required" } };
  if (input.kind !== "USB" && input.kind !== "NETWORK" && input.kind !== "SERIAL_STUB") {
    return { ok: false, status: 400, body: { error: "Unknown printer kind" } };
  }
  if (input.widthMm !== 58 && input.widthMm !== 80) {
    return { ok: false, status: 400, body: { error: "Width must be 58 or 80" } };
  }
  if (input.kind === "NETWORK") {
    if (!input.host?.trim() || !input.port || input.port < 1 || input.port > 65535) {
      return { ok: false, status: 400, body: { error: "Network printer needs host and port" } };
    }
    return {
      ok: true,
      body: { kind: "NETWORK", widthMm: input.widthMm, host: input.host.trim(), port: input.port },
    };
  }
  return { ok: true, body: { kind: input.kind, widthMm: input.widthMm, host: null, port: null } };
}

export async function recordClientOp(input: {
  existing: { responseJson: unknown } | null;
  save: () => Promise<{ responseJson: unknown }>;
}): Promise<{ replayed: boolean; responseJson: unknown }> {
  if (input.existing) return { replayed: true, responseJson: input.existing.responseJson };
  const saved = await input.save();
  return { replayed: false, responseJson: saved.responseJson };
}
