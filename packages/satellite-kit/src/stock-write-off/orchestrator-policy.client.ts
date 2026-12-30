import type { StockWriteOffPolicyDto, StockWriteOffTimingMode } from "@era/contracts";
import { stockWriteOffPolicySchema, stockWriteOffPolicyPutSchema } from "@era/contracts";
import {
  resolveOrchestratorBaseUrl,
  resolveControlPlaneBearerToken,
} from "../tenancy/resolve-orchestrator-url";

async function orchFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = resolveControlPlaneBearerToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(init?.headers as Record<string, string> | undefined),
  };
  const res = await fetch(`${resolveOrchestratorBaseUrl({ fallback: "http://127.0.0.1:4000" })}${path}`, {
    ...init,
    headers,
  });
  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = { message: text };
    }
  }
  if (!res.ok) {
    throw new Error(`Orchestrator ${path} failed: ${res.status}`);
  }
  return json as T;
}

export async function fetchStockWriteOffPolicy(
  organizationId: string,
  satelliteKey: string,
): Promise<StockWriteOffPolicyDto | null> {
  const q = new URLSearchParams({ organizationId, satelliteKey });
  const raw = await orchFetch<unknown>(`/internal/v1/stock-write-off/policy?${q.toString()}`, {
    method: "GET",
    headers: { "x-era-organization-id": organizationId },
  });
  if (raw == null || raw === "") return null;
  const parsed = stockWriteOffPolicySchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function putStockWriteOffPolicy(input: {
  organizationId: string;
  satelliteKey: string;
  timingMode: StockWriteOffTimingMode;
  actorUserId?: string | null;
}): Promise<StockWriteOffPolicyDto> {
  const body = stockWriteOffPolicyPutSchema.parse({
    organizationId: input.organizationId,
    satelliteKey: input.satelliteKey,
    timingMode: input.timingMode,
  });
  const raw = await orchFetch<unknown>(`/internal/v1/stock-write-off/policy`, {
    method: "PUT",
    body: JSON.stringify({ ...body, actorUserId: input.actorUserId ?? undefined }),
    headers: { "x-era-organization-id": input.organizationId },
  });
  return stockWriteOffPolicySchema.parse(raw);
}