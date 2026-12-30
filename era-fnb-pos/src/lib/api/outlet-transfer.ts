import { apiFetch, FnbApiError } from "@/lib/api/client";
import type { ManagerConfirmation } from "@/lib/api/manager-requests";

export type TransferMode = "FULL_TABLE" | "MERGE" | "LINES";

export async function fetchTransferTargetOutlets() {
  const { data } = await apiFetch<{ outlets: Array<{ id: string; code: string; name: string }> }>(
    "/api/outlets/transfer-targets",
  );
  return { data };
}

export async function fetchTransferTargetTables(outletId: string) {
  return apiFetch<{
    tables: Array<{
      id: string;
      code: string;
      name?: string | null;
      state: string;
      openTicketId?: string | null;
    }>;
    openTickets: Array<{
      id: string;
      waiterLabel?: string | null;
      totalAzn?: string | number;
      table?: { code?: string; name?: string | null } | null;
    }>;
  }>(`/api/outlets/${encodeURIComponent(outletId)}/transfer-tables`);
}

export async function previewOutletTransfer(
  ticketId: string,
  body: {
    mode: TransferMode;
    targetOutletId: string;
    targetTableId?: string;
    targetTicketId?: string;
    lineIds?: string[];
  },
) {
  return apiFetch<{ preview: unknown }>(`/api/tickets/${encodeURIComponent(ticketId)}/transfer/preview`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function executeOutletTransferApi(
  ticketId: string,
  body: {
    mode: TransferMode;
    targetOutletId: string;
    targetTableId?: string;
    targetTicketId?: string;
    lineIds?: string[];
    managerConfirmation?: ManagerConfirmation;
  },
  idempotencyKey?: string,
) {
  const { res, data } = await apiFetch<unknown>(`/api/tickets/${encodeURIComponent(ticketId)}/transfer`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
  });
  if (!res.ok) throw new FnbApiError(res.status, data as import("@/lib/api/client").ApiErrorBody);
  return data;
}