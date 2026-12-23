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

export type FiscalSaleQueuePrismaDelegate = {
  findUnique(args: {
    where: {
      organizationId_fiscalDeviceId_documentRef: {
        organizationId: string;
        fiscalDeviceId: string;
        documentRef: string;
      };
    };
  }): Promise<FiscalSaleQueueRow | null>;
  findMany(args: {
    where: Record<string, unknown>;
    orderBy?: Record<string, unknown>;
    select?: Record<string, unknown>;
    distinct?: string[];
    take?: number;
  }): Promise<FiscalSaleQueueRow[]>;
  findFirst(args: {
    where: Record<string, unknown>;
    orderBy?: Record<string, unknown>;
    select?: Record<string, unknown>;
  }): Promise<Pick<FiscalSaleQueueRow, "prevDocNumber"> | null>;
  upsert(args: {
    where: {
      organizationId_fiscalDeviceId_documentRef: {
        organizationId: string;
        fiscalDeviceId: string;
        documentRef: string;
      };
    };
    create: Record<string, unknown>;
    update: Record<string, unknown>;
  }): Promise<FiscalSaleQueueRow>;
  update(args: {
    where: {
      organizationId_fiscalDeviceId_documentRef: {
        organizationId: string;
        fiscalDeviceId: string;
        documentRef: string;
      };
    };
    data: Record<string, unknown>;
  }): Promise<unknown>;
  updateMany(args: {
    where: Record<string, unknown>;
    data: Record<string, unknown>;
  }): Promise<unknown>;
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

export function createPrismaFiscalSaleQueueStore(
  delegate: FiscalSaleQueuePrismaDelegate,
): FiscalSaleQueueStore {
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
    async listDevicesWithBacklog() {
      const rows = await delegate.findMany({
        where: { status: { in: ["WAITING_REGISTER", "PENDING", "IN_FLIGHT"] } },
        distinct: ["fiscalDeviceId"],
        select: { fiscalDeviceId: true },
        take: 200,
      });
      return [...new Set(rows.map((r) => r.fiscalDeviceId))];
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