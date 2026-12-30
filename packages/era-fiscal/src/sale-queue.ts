import type { SaleInput, SaleResult } from "./types";

export type FiscalSaleQueueStatus =
  | "PENDING"
  | "IN_FLIGHT"
  | "WAITING_REGISTER"
  | "COMPLETED"
  | "MANUAL_REVIEW";

export type FiscalSaleQueueRecord = {
  organizationId: string;
  fiscalDeviceId: string;
  documentRef: string;
  intRef: string;
  status: FiscalSaleQueueStatus;
  saleInput: SaleInput;
  result?: SaleResult;
  prevDocNumber?: string;
  lastError?: string;
  /** Memory store only — when status became IN_FLIGHT (ms). */
  inFlightSince?: number;
};

export type FiscalSaleQueueUpsert = {
  organizationId: string;
  fiscalDeviceId: string;
  documentRef: string;
  intRef: string;
  saleInput: SaleInput;
};

export type FiscalSaleQueueDrainTarget = {
  organizationId: string;
  fiscalDeviceId: string;
};

export interface FiscalSaleQueueStore {
  get(
    organizationId: string,
    documentRef: string,
    fiscalDeviceId: string,
  ): Promise<FiscalSaleQueueRecord | undefined>;
  upsertPending(input: FiscalSaleQueueUpsert): Promise<FiscalSaleQueueRecord>;
  markCompleted(
    organizationId: string,
    documentRef: string,
    fiscalDeviceId: string,
    result: SaleResult,
  ): Promise<void>;
  markWaiting(
    organizationId: string,
    documentRef: string,
    fiscalDeviceId: string,
    lastError?: string,
  ): Promise<void>;
  markManualReview(
    organizationId: string,
    documentRef: string,
    fiscalDeviceId: string,
    reason: string,
  ): Promise<void>;
  /** Atomically mark a backlog row IN_FLIGHT so drain cannot resend concurrently. */
  tryAcquireForSend(
    organizationId: string,
    documentRef: string,
    fiscalDeviceId: string,
  ): Promise<boolean>;
  /** Restore IN_FLIGHT to a backlog status after an unexpected failure. */
  releaseInFlight(
    organizationId: string,
    documentRef: string,
    fiscalDeviceId: string,
    status: "PENDING" | "WAITING_REGISTER",
  ): Promise<void>;
  /**
   * Claim a stale IN_FLIGHT row for drain recovery (not recently touched).
   * Returns false while another process may still be sending.
   */
  tryAcquireStaleInFlight(
    organizationId: string,
    documentRef: string,
    fiscalDeviceId: string,
    staleAfterMs: number,
  ): Promise<boolean>;
  /** Last fiscal document_number successfully linked on this device (for prev_doc_number). */
  lastPrevDocNumber(fiscalDeviceId: string): Promise<string | undefined>;
  rememberPrevDocNumber(fiscalDeviceId: string, documentNumber: string): Promise<void>;
  listWaitingForDevice(fiscalDeviceId: string): Promise<FiscalSaleQueueRecord[]>;
  /** Devices with backlog for one org (tenant-scoped Prisma / explicit filter). */
  listDevicesWithBacklogForOrganization(organizationId: string): Promise<string[]>;
  /** Distinct device keys with backlog for one org inside tenant context. */
  listBacklogDrainTargetsForOrganization(
    organizationId: string,
  ): Promise<FiscalSaleQueueDrainTarget[]>;
  /** Backlog rows for one device (PENDING + WAITING_REGISTER), oldest first. */
  listBacklogForDevice(fiscalDeviceId: string): Promise<FiscalSaleQueueRecord[]>;
}

export function createMemoryFiscalSaleQueueStore(): FiscalSaleQueueStore {
  const byKey = new Map<string, FiscalSaleQueueRecord>();
  const prevDoc = new Map<string, string>();

  const key = (org: string, ref: string, dev: string) => `${org}|${ref}|${dev}`;

  return {
    async get(organizationId, documentRef, fiscalDeviceId) {
      return byKey.get(key(organizationId, documentRef, fiscalDeviceId));
    },
    async upsertPending(input) {
      const k = key(input.organizationId, input.documentRef, input.fiscalDeviceId);
      const existing = byKey.get(k);
      if (existing?.status === "COMPLETED" && existing.result) {
        return existing;
      }
      const preserveStatus =
        existing?.status === "MANUAL_REVIEW" ||
        existing?.status === "WAITING_REGISTER" ||
        existing?.status === "IN_FLIGHT";
      const row: FiscalSaleQueueRecord = {
        organizationId: input.organizationId,
        fiscalDeviceId: input.fiscalDeviceId,
        documentRef: input.documentRef,
        intRef: input.intRef,
        status: preserveStatus ? existing!.status : "PENDING",
        saleInput: input.saleInput,
        prevDocNumber: existing?.prevDocNumber ?? prevDoc.get(input.fiscalDeviceId),
      };
      byKey.set(k, row);
      return row;
    },
    async tryAcquireForSend(organizationId, documentRef, fiscalDeviceId) {
      const k = key(organizationId, documentRef, fiscalDeviceId);
      const row = byKey.get(k);
      if (!row) return false;
      if (row.status === "IN_FLIGHT" || row.status === "COMPLETED") return false;
      if (row.status !== "PENDING" && row.status !== "WAITING_REGISTER") return false;
      byKey.set(k, { ...row, status: "IN_FLIGHT", inFlightSince: Date.now() });
      return true;
    },
    async releaseInFlight(organizationId, documentRef, fiscalDeviceId, status) {
      const k = key(organizationId, documentRef, fiscalDeviceId);
      const row = byKey.get(k);
      if (!row || row.status !== "IN_FLIGHT") return;
      byKey.set(k, { ...row, status });
    },
    async tryAcquireStaleInFlight(organizationId, documentRef, fiscalDeviceId, staleAfterMs) {
      const k = key(organizationId, documentRef, fiscalDeviceId);
      const row = byKey.get(k);
      if (!row || row.status !== "IN_FLIGHT") return false;
      const touchedAt = row.inFlightSince ?? 0;
      if (Date.now() - touchedAt < staleAfterMs) return false;
      byKey.set(k, { ...row, inFlightSince: Date.now() });
      return true;
    },
    async markCompleted(organizationId, documentRef, fiscalDeviceId, result) {
      const k = key(organizationId, documentRef, fiscalDeviceId);
      const row = byKey.get(k);
      if (!row) return;
      byKey.set(k, { ...row, status: "COMPLETED", result, lastError: undefined });
      const docNo = result.fiscalMetadata?.documentNumber;
      if (docNo) prevDoc.set(fiscalDeviceId, docNo);
    },
    async markWaiting(organizationId, documentRef, fiscalDeviceId, lastError) {
      const k = key(organizationId, documentRef, fiscalDeviceId);
      const row = byKey.get(k);
      if (!row) return;
      byKey.set(k, { ...row, status: "WAITING_REGISTER", lastError });
    },
    async markManualReview(organizationId, documentRef, fiscalDeviceId, reason) {
      const k = key(organizationId, documentRef, fiscalDeviceId);
      const row = byKey.get(k);
      if (!row) return;
      byKey.set(k, { ...row, status: "MANUAL_REVIEW", lastError: reason });
    },
    async lastPrevDocNumber(fiscalDeviceId) {
      return prevDoc.get(fiscalDeviceId);
    },
    async rememberPrevDocNumber(fiscalDeviceId, documentNumber) {
      if (documentNumber.trim()) prevDoc.set(fiscalDeviceId, documentNumber.trim());
    },
    async listWaitingForDevice(fiscalDeviceId) {
      return [...byKey.values()].filter(
        (r) =>
          r.fiscalDeviceId === fiscalDeviceId &&
          (r.status === "WAITING_REGISTER" || r.status === "PENDING"),
      );
    },
    async listDevicesWithBacklogForOrganization(organizationId: string) {
      const targets = await this.listBacklogDrainTargetsForOrganization(organizationId);
      return [...new Set(targets.map((t) => t.fiscalDeviceId))];
    },
    async listBacklogDrainTargetsForOrganization(organizationId: string) {
      const org = organizationId.trim();
      if (!org) return [];
      const keys = new Set<string>();
      const targets: FiscalSaleQueueDrainTarget[] = [];
      for (const row of byKey.values()) {
        if (row.organizationId !== org) continue;
        if (
          row.status !== "PENDING" &&
          row.status !== "WAITING_REGISTER" &&
          row.status !== "IN_FLIGHT"
        ) {
          continue;
        }
        const composite = `${row.organizationId}|${row.fiscalDeviceId}`;
        if (keys.has(composite)) continue;
        keys.add(composite);
        targets.push({
          organizationId: row.organizationId,
          fiscalDeviceId: row.fiscalDeviceId,
        });
      }
      return targets;
    },
    async listBacklogForDevice(fiscalDeviceId) {
      return [...byKey.values()]
        .filter(
          (r) =>
            r.fiscalDeviceId === fiscalDeviceId &&
            r.status === "PENDING" ||
            r.status === "WAITING_REGISTER" ||
            r.status === "IN_FLIGHT",
        )
        .sort((a, b) => a.documentRef.localeCompare(b.documentRef));
    },
    clear() {
      byKey.clear();
      prevDoc.clear();
    },
  } as FiscalSaleQueueStore & { clear(): void };
}

let globalQueue: FiscalSaleQueueStore | null = null;

export function getFiscalSaleQueueStore(): FiscalSaleQueueStore | null {
  return globalQueue;
}

export function setFiscalSaleQueueStore(store: FiscalSaleQueueStore | null): void {
  globalQueue = store;
}

export function resetFiscalSaleQueueStoreForTests(): void {
  globalQueue = null;
}