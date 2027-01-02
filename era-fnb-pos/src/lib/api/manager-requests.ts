import { apiFetch } from "@/lib/api/client";

export type ManagerConfirmation = { login?: string; pin: string; card?: string };

export async function createManagerRequest(input: {
  ticketId: string;
  operationType: string;
  params: Record<string, unknown>;
  reason?: string;
  idempotencyKey?: string;
}) {
  return apiFetch<{ request: { id: string }; created: boolean }>("/api/manager-requests", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function fetchManagerRequests(query: {
  tab: string;
  operationType?: string;
  waiterId?: string;
}) {
  const q = new URLSearchParams({ tab: query.tab });
  if (query.operationType?.trim()) q.set("operationType", query.operationType.trim());
  if (query.waiterId?.trim()) q.set("waiterId", query.waiterId.trim());
  return apiFetch<{ requests: unknown[] }>(`/api/manager-requests?${q.toString()}`);
}

export async function fetchManagerRequest(id: string) {
  return apiFetch<{ request: unknown }>(`/api/manager-requests/${encodeURIComponent(id)}`);
}

export async function fetchPendingManagerRequestCount() {
  return apiFetch<{ count: number }>("/api/manager-requests/pending-count");
}

export async function decideManagerRequest(
  id: string,
  body: { approve: boolean; comment?: string; managerConfirmation?: ManagerConfirmation },
) {
  return apiFetch<unknown>(`/api/manager-requests/${encodeURIComponent(id)}/decide`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function withdrawManagerRequest(id: string) {
  return apiFetch<{ ok: boolean }>(`/api/manager-requests/${encodeURIComponent(id)}/withdraw`, {
    method: "PATCH",
  });
}

export async function verifyManagerPin(input: {
  operationType: string;
  outletId?: string;
  login?: string;
  pin: string;
  card?: string;
}) {
  return apiFetch<{ ok: boolean }>("/api/manager/verify", {
    method: "POST",
    body: JSON.stringify(input),
  });
}