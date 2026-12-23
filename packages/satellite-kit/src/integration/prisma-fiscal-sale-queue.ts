import { randomUUID } from "crypto";
import {
  type FiscalSaleQueueStore,
  type FiscalSaleQueueUpsert,
  type SaleInput,
  type SaleResult,
} from "@era/fiscal";

export type FiscalSaleQueueRow = {
  organizationId: string;
  fiscalDeviceId: string;
  documentRef: string;
  intRef: string;
  status: string;
  saleInputJson: string;
  resultJson: string | null;
  prevDocNumber: string | null;
  lastError: string | null;
  createdAt?: Date;
  updatedAt?: Date;
};

/** Loose shape so each satellite's generated Prisma client is assignable. */
export type FiscalSaleQueuePrismaDelegate = {
  findUnique(args: unknown): Promise<FiscalSaleQueueRow | null>;
  findMany(args: unknown): Promise<FiscalSaleQueueRow[]>;
  findFirst(args: unknown): Promise<Pick<FiscalSaleQueueRow, "prevDocNumber"> | null>;
  upsert(args: unknown): Promise<FiscalSaleQueueRow>;
  update(args: unknown): Promise<unknown>;
  updateMany(args: unknown): Promise<unknown>;
};

function parseSaleInput(raw: string): SaleInput {
  return JSON.parse(raw) as SaleInput;
}

function parseResult(raw: string | null): SaleResult | undefined {
  if (!raw) return undefined;
  return JSON.parse(raw) as SaleResult;
}

function mapRow(row: FiscalSaleQueueRow) {
  const result = parseResult(row.resultJson);
  return {
    organizationId: row.organizationId,
    fiscalDeviceId: row.fiscalDeviceId,
    documentRef: row.documentRef,
    intRef: row.intRef,
    status: row.status as
      | "PENDING"
      | "IN_FLIGHT"
      | "WAITING_REGISTER"
      | "COMPLETED"
      | "MANUAL_REVIEW",
    saleInput: parseSaleInput(row.saleInputJson),
    result,
    prevDocNumber: row.prevDocNumber ?? undefined,
    lastError: row.lastError ?? undefined,
  };
}

export type CreatePrismaFiscalSaleQueueStoreOptions = {
  /**
   * Unscoped Prisma delegate (no tenant extension) for backlog discovery on
   * background timers. Required on SHARED where the process org bind is cleared.
   * Pass a factory so unit tests that mock `@prisma/client` are not forced to
   * construct a client when the store is registered outside the drain timer.
   */
  discoverDelegate?: FiscalSaleQueuePrismaDelegate | (() => FiscalSaleQueuePrismaDelegate);
};

function resolveDiscoverDelegate(
  discover: CreatePrismaFiscalSaleQueueStoreOptions["discoverDelegate"],
  tenantDelegate: FiscalSaleQueuePrismaDelegate,
): FiscalSaleQueuePrismaDelegate {
  if (typeof discover === "function") return discover();
  if (discover) return discover;
  return tenantDelegate;
}

export function createPrismaFiscalSaleQueueStore(
  delegate: FiscalSaleQueuePrismaDelegate,
  options?: CreatePrismaFiscalSaleQueueStoreOptions,
): FiscalSaleQueueStore {
  const discoverOption = options?.discoverDelegate;
  const uniqueWhere = (
    organizationId: string,
    documentRef: string,
    fiscalDeviceId: string,
  ) => ({
    organizationId_fiscalDeviceId_documentRef: {
      organizationId,
      fiscalDeviceId,
      documentRef,
    },
  });

  return {
    async get(organizationId, documentRef, fiscalDeviceId) {
      const row = await delegate.findUnique({
        where: uniqueWhere(organizationId, documentRef, fiscalDeviceId),
      });
      if (!row) return undefined;
      return mapRow(row);
    },
    async upsertPending(input: FiscalSaleQueueUpsert) {
      const key = uniqueWhere(
        input.organizationId,
        input.documentRef,
        input.fiscalDeviceId,
      );
      const existing = await delegate.findUnique({ where: key });
      if (existing?.status === "COMPLETED" && existing.resultJson) {
        return mapRow(existing);
      }
      const row = await delegate.upsert({
        where: key,
        create: {
          id: randomUUID(),
          organizationId: input.organizationId,
          fiscalDeviceId: input.fiscalDeviceId,
          documentRef: input.documentRef,
          intRef: input.intRef,
          status: "PENDING",
          saleInputJson: JSON.stringify(input.saleInput),
        },
        update: {
          intRef: input.intRef,
          saleInputJson: JSON.stringify(input.saleInput),
          ...(existing?.status === "MANUAL_REVIEW" ||
          existing?.status === "WAITING_REGISTER" ||
          existing?.status === "IN_FLIGHT"
            ? { status: existing.status }
            : {}),
        },
      });
      return mapRow(row);
    },
    async markCompleted(organizationId, documentRef, fiscalDeviceId, result) {
      await delegate.update({
        where: uniqueWhere(organizationId, documentRef, fiscalDeviceId),
        data: {
          status: "COMPLETED",
          resultJson: JSON.stringify(result),
          lastError: null,
          prevDocNumber: result.fiscalMetadata?.documentNumber ?? undefined,
        },
      });
    },
    async markWaiting(organizationId, documentRef, fiscalDeviceId, lastError) {
      await delegate.update({
        where: uniqueWhere(organizationId, documentRef, fiscalDeviceId),
        data: { status: "WAITING_REGISTER", lastError: lastError ?? null },
      });
    },
    async markManualReview(organizationId, documentRef, fiscalDeviceId, reason) {
      await delegate.update({
        where: uniqueWhere(organizationId, documentRef, fiscalDeviceId),
        data: { status: "MANUAL_REVIEW", lastError: reason },
      });
    },
    async tryAcquireForSend(organizationId, documentRef, fiscalDeviceId) {
      const result = await delegate.updateMany({
        where: {
          organizationId,
          fiscalDeviceId,
          documentRef,
          status: { in: ["PENDING", "WAITING_REGISTER"] },
        },
        data: { status: "IN_FLIGHT" },
      });
      return Number((result as { count?: number }).count ?? 0) > 0;
    },
    async releaseInFlight(organizationId, documentRef, fiscalDeviceId, status) {
      await delegate.updateMany({
        where: {
          organizationId,
          fiscalDeviceId,
          documentRef,
          status: "IN_FLIGHT",
        },
        data: { status },
      });
    },
    async tryAcquireStaleInFlight(
      organizationId,
      documentRef,
      fiscalDeviceId,
      staleAfterMs,
    ) {
      const cutoff = new Date(Date.now() - staleAfterMs);
      const result = await delegate.updateMany({
        where: {
          organizationId,
          fiscalDeviceId,
          documentRef,
          status: "IN_FLIGHT",
          updatedAt: { lt: cutoff },
        },
        data: { updatedAt: new Date() },
      });
      return Number((result as { count?: number }).count ?? 0) > 0;
    },
    async lastPrevDocNumber(fiscalDeviceId) {
      const row = await delegate.findFirst({
        where: { fiscalDeviceId, status: "COMPLETED", prevDocNumber: { not: null } },
        orderBy: { updatedAt: "desc" },
        select: { prevDocNumber: true },
      });
      return row?.prevDocNumber?.trim() || undefined;
    },
    async rememberPrevDocNumber(fiscalDeviceId, documentNumber) {
      await delegate.updateMany({
        where: { fiscalDeviceId, status: "COMPLETED" },
        data: { prevDocNumber: documentNumber },
      });
    },
    async listWaitingForDevice(fiscalDeviceId) {
      return delegate
        .findMany({
          where: {
            fiscalDeviceId,
            status: { in: ["WAITING_REGISTER", "PENDING"] },
          },
          orderBy: { createdAt: "asc" },
        })
        .then((rows) => rows.map(mapRow));
    },
    async listBacklogDrainTargets() {
      const discovery = resolveDiscoverDelegate(discoverOption, delegate);
      const rows = await discovery.findMany({
        where: { status: { in: ["WAITING_REGISTER", "PENDING", "IN_FLIGHT"] } },
        distinct: ["organizationId", "fiscalDeviceId"],
        select: { organizationId: true, fiscalDeviceId: true },
        take: 200,
      });
      const keys = new Set<string>();
      const targets: { organizationId: string; fiscalDeviceId: string }[] = [];
      for (const row of rows) {
        const organizationId = row.organizationId.trim();
        const fiscalDeviceId = row.fiscalDeviceId.trim();
        if (!organizationId || !fiscalDeviceId) continue;
        const composite = `${organizationId}|${fiscalDeviceId}`;
        if (keys.has(composite)) continue;
        keys.add(composite);
        targets.push({ organizationId, fiscalDeviceId });
      }
      return targets;
    },
    async listDevicesWithBacklog() {
      const targets = await this.listBacklogDrainTargets();
      return [...new Set(targets.map((t) => t.fiscalDeviceId))];
    },
    async listBacklogForDevice(fiscalDeviceId) {
      const rows = await delegate.findMany({
        where: {
          fiscalDeviceId,
          status: { in: ["WAITING_REGISTER", "PENDING", "IN_FLIGHT"] },
        },
        orderBy: { createdAt: "asc" },
      });
      return rows.map(mapRow);
    },
  };
}