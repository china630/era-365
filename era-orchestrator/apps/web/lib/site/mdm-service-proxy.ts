import { NextRequest, NextResponse } from "next/server";
import { getSecret } from "@era/satellite-kit/secrets";
import { ensureManagedSecretsFresh } from "@era/satellite-kit/secrets/store";
import { readOrchBffTokens } from "../orch-bff-server";

/**
 * Node route (not Edge middleware). Edge cannot open Postgres, so the MDM
 * service token is resolved here: encrypted store, then env.
 */
export async function proxyMdmService(
  request: NextRequest,
  destPath: string,
): Promise<NextResponse> {
  const cookieAuth = (await readOrchBffTokens()).accessToken;
  const callerAuth =
    cookieAuth != null
      ? `Bearer ${cookieAuth}`
      : (request.headers.get("authorization")?.trim() ?? "");
  if (!callerAuth.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureManagedSecretsFresh();
  let serviceToken = "";
  try {
    serviceToken = getSecret("MDM_INTERNAL_SERVICE_TOKEN");
  } catch (err) {
    const message = err instanceof Error ? err.message : "MDM_INTERNAL_SERVICE_TOKEN is required in production";
    return NextResponse.json({ error: message }, { status: 503 });
  }
  if (!serviceToken && process.env.NODE_ENV !== "production") {
    try {
      serviceToken = getSecret("ORCHESTRATOR_INTERNAL_SERVICE_TOKEN");
    } catch {
      serviceToken = "";
    }
    serviceToken =
      serviceToken ||
      getSecret("CONTROL_PLANE_SERVICE_TOKEN").trim() ||
      getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim() ||
      "";
  }
  if (!serviceToken && process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "MDM_INTERNAL_SERVICE_TOKEN is required in production" },
      { status: 503 },
    );
  }
  const api = (
    process.env.ORCH_API_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_ORCH_API_URL ||
    "http://127.0.0.1:4000"
  ).replace(/\/$/, "");
  const dest = new URL(`${api}${destPath}`);
  request.nextUrl.searchParams.forEach((value, key) => dest.searchParams.set(key, value));
  const orgId = request.headers.get("x-organization-id")?.trim();
  if (orgId && !dest.searchParams.has("organizationId")) {
    dest.searchParams.set("organizationId", orgId);
  }
  const headers = new Headers();
  headers.set("authorization", callerAuth);
  if (serviceToken) headers.set("x-service-token", serviceToken);
  if (orgId) headers.set("x-organization-id", orgId);
  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: "manual",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.arrayBuffer();
  }
  const upstream = await fetch(dest, init);
  const body = await upstream.arrayBuffer();
  return new NextResponse(body, {
    status: upstream.status,
    headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
  });
}
