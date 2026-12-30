import {
  authCookieName,
  fetchSubscriptionSnapshot,
  getBearerOrCookieToken,
  getSatelliteTenantContext,
  hasActiveModule,
  parseActiveModules,
  satelliteOrganizationId,
  satelliteRuntimeConfig,
  verifySatelliteSession,
} from "@era/satellite-kit";
import { cookies, headers } from "next/headers";
import { nestHttpFrame } from "@/lib/nest-http-context";
import { getSecret } from "@era/satellite-kit/secrets";

function engineBaseUrl(): string {
  return process.env.ERA_BANK_CORE_URL?.replace(/\/$/, "") ?? "http://localhost:4300";
}

function serviceToken(): string {
  try {
    return getSecret("BANK_CORE_SERVICE_TOKEN").trim();
  } catch {
    return "";
  }
}

function processBindBankOrgId(): string {
  try {
    const id = satelliteOrganizationId();
    return id === "demo-org" ? "" : id;
  } catch {
    return "";
  }
}

/** Request tenant first (ALS / verified staff session), process bind only for appliance. */
async function requestBankOrgId(): Promise<string> {
  const als = getSatelliteTenantContext()?.organizationId?.trim();
  if (als) return als;
  const jwt = await resolveUserJwt();
  if (jwt) {
    try {
      const session = await verifySatelliteSession(jwt);
      if (session.organizationId?.trim()) return session.organizationId.trim();
    } catch {
      /* ignore invalid session; fall through */
    }
  }
  return processBindBankOrgId();
}

export class BankEngineError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown, message?: string) {
    super(message ?? `Bank core request failed (${status})`);
    this.name = "BankEngineError";
    this.status = status;
    this.body = body;
  }
}

export class BankingEntitlementError extends Error {
  readonly status = 403;
  readonly moduleKey: string;

  constructor(moduleKey: string) {
    super(`Banking module not active: ${moduleKey}`);
    this.name = "BankingEntitlementError";
    this.moduleKey = moduleKey;
  }
}

export async function loadBankSubscriptionSnapshot(): Promise<Record<string, unknown> | null> {
  const base = (
    process.env.CONTROL_PLANE_URL ??
    process.env.ORCHESTRATOR_EVENT_URL ??
    ""
  ).replace(/\/$/, "");
  const ownToken = getSecret("CONTROL_PLANE_SERVICE_TOKEN").trim();
  if (!ownToken && (process.env.NODE_ENV ?? "").toLowerCase() === "production") {
    throw new Error("CONTROL_PLANE_SERVICE_TOKEN is required in production");
  }
  const token =
    ownToken ||
    ((process.env.NODE_ENV ?? "").toLowerCase() === "production"
      ? ""
      : getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim());

  // Prefer internal snapshot (service token). /v1/subscription/me is JWT-only.
  const BANK_ORG_ID = await requestBankOrgId();
  if (base && BANK_ORG_ID) {
    try {
      const res = await fetch(
        `${base}/internal/v1/subscription/snapshot?organizationId=${encodeURIComponent(BANK_ORG_ID)}`,
        {
          headers: token
            ? {
                Authorization: `Bearer ${token}`,
                "x-service-token": token,
              }
            : {},
        },
      );
      if (res.ok) {
        return (await res.json()) as Record<string, unknown>;
      }
    } catch {
      /* fall through */
    }
  }

  if (!BANK_ORG_ID) return null;
  return fetchSubscriptionSnapshot(BANK_ORG_ID);
}

export async function assertBankingEntitlement(
  moduleKey = "industry_banking",
): Promise<void> {
  const BANK_ORG_ID = await requestBankOrgId();
  if (!BANK_ORG_ID) {
    if (process.env.NODE_ENV !== "production") return;
    throw new BankingEntitlementError(moduleKey);
  }
  const snapshot = await loadBankSubscriptionSnapshot();
  const strict = process.env.ERA_BANK_ENTITLEMENTS_STRICT === "true";
  if (!snapshot) {
    if (process.env.NODE_ENV !== "production") return;
    // Fail-open when CP is unreachable so local docker ops UI stays usable.
    if (strict) throw new BankingEntitlementError(moduleKey);
    return;
  }
  // Demo slug orgs (e.g. demo-bank-org-001) are not UUIDs — orch returns an
  // empty snapshot. Do not block ops lists unless strict mode is on.
  if (parseActiveModules(snapshot).size === 0) {
    if (process.env.NODE_ENV !== "production" || !strict) return;
    throw new BankingEntitlementError(moduleKey);
  }
  if (hasActiveModule(snapshot, moduleKey)) return;

  // Demo/docker often seeds only the satellite gate SKU. L2 banking_* modules
  // are then covered by industry_banking until commercial SKUs are split.
  if (
    moduleKey.startsWith("banking_") &&
    hasActiveModule(snapshot, "industry_banking")
  ) {
    return;
  }

  throw new BankingEntitlementError(moduleKey);
}

async function resolveUserJwt(): Promise<string | undefined> {
  let cookieStore: Awaited<ReturnType<typeof cookies>>;
  let headerStore: Awaited<ReturnType<typeof headers>>;
  try {
    cookieStore = await cookies();
    headerStore = await headers();
  } catch {
    const frame = nestHttpFrame();
    if (!frame) return undefined;
    cookieStore = frame.cookies as Awaited<ReturnType<typeof cookies>>;
    headerStore = frame.headers as Awaited<ReturnType<typeof headers>>;
  }
  return (
    getBearerOrCookieToken(cookieStore, headerStore, authCookieName()) ??
    undefined
  );
}

export type ForwardToBankCoreInput = {
  method: string;
  /** Engine path starting with /api/v1/… */
  path: string;
  body?: string | null;
  userJwt?: string;
  /** Ops staff id for maker-checker when calling via service token */
  opsUserId?: string;
  idempotencyKey?: string;
  searchParams?: URLSearchParams;
  entitlementModule?: string;
};

/** Thin BFF helper — forwards to era-bank-core; never persists balances locally. */
export async function forwardToBankCore(
  input: ForwardToBankCoreInput,
): Promise<Response> {
  if (input.entitlementModule) {
    await assertBankingEntitlement(input.entitlementModule);
  } else {
    await assertBankingEntitlement("industry_banking");
  }

  const userJwt = input.userJwt ?? (await resolveUserJwt());
  const url = new URL(
    `${engineBaseUrl()}${input.path.startsWith("/") ? input.path : `/${input.path}`}`,
  );
  if (input.searchParams) {
    input.searchParams.forEach((value, key) => {
      url.searchParams.set(key, value);
    });
  }

  const orgId = await requestBankOrgId();
  if (satelliteRuntimeConfig().deploymentTopology === "SHARED" && !orgId) {
    throw new BankEngineError(
      400,
      { error: "organizationId is required" },
      "organizationId is required",
    );
  }

  const reqHeaders: Record<string, string> = {
    Accept: "application/json",
  };
  if (orgId) {
    reqHeaders["X-Organization-Id"] = orgId;
  }
  // Prefer service-token auth for BFF→core. Satellite session JWT must NOT be
  // sent as Authorization — BankAuthGuard reads Bearer first and rejects it.
  const bankCoreToken = serviceToken();
  if (bankCoreToken) {
    reqHeaders["X-Service-Token"] = bankCoreToken;
    reqHeaders.Authorization = `Bearer ${bankCoreToken}`;
  } else if (userJwt) {
    reqHeaders.Authorization = `Bearer ${userJwt}`;
  }
  if (input.opsUserId) {
    reqHeaders["X-Ops-User-Id"] = input.opsUserId;
  }
  if (input.idempotencyKey) {
    reqHeaders["Idempotency-Key"] = input.idempotencyKey;
  }
  if (input.body != null && input.method !== "GET" && input.method !== "HEAD") {
    reqHeaders["Content-Type"] = "application/json";
  }

  const res = await fetch(url.toString(), {
    method: input.method,
    headers: reqHeaders,
    body:
      input.method === "GET" || input.method === "HEAD"
        ? undefined
        : (input.body ?? undefined),
    cache: "no-store",
  });

  const text = await res.text();
  return new Response(text, {
    status: res.status,
    headers: {
      "Content-Type": res.headers.get("content-type") ?? "application/json",
      "Cache-Control": "no-store",
    },
  });
}

export function enginePath(
  prefix: string,
  segments: string[] | undefined,
  search = "",
): string {
  const tail = segments?.length ? `/${segments.join("/")}` : "";
  return `/api/v1/${prefix}${tail}${search}`;
}
