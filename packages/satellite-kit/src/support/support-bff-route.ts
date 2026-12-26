import { kitResultToNext, type KitHttpResult } from "../tenancy/organization-bind";
import { proxySupportStaffBff } from "./support-bff-core";

function pathSegmentsFromRequest(request: Request): string[] {
  const url = new URL(request.url);
  const marker = "/api/support/";
  const idx = url.pathname.indexOf(marker);
  if (idx < 0) {
    const bare = url.pathname.replace(/^\/api\/support\/?$/, "");
    return bare ? [] : [];
  }
  return url.pathname
    .slice(idx + marker.length)
    .split("/")
    .filter(Boolean);
}

export async function handleSupportBffRequest(request: Request): Promise<KitHttpResult> {
  const url = new URL(request.url);
  const segments = pathSegmentsFromRequest(request);
  const body =
    request.method === "GET" || request.method === "HEAD"
      ? undefined
      : await request.arrayBuffer();
  return proxySupportStaffBff({
    headers: request.headers,
    method: request.method,
    pathSegments: segments,
    body,
    search: url.search,
  });
}

async function toResponse(request: Request): Promise<Response> {
  return kitResultToNext(await handleSupportBffRequest(request));
}

export async function GET(request: Request): Promise<Response> {
  return toResponse(request);
}

export async function POST(request: Request): Promise<Response> {
  return toResponse(request);
}

export async function PUT(request: Request): Promise<Response> {
  return toResponse(request);
}

export async function PATCH(request: Request): Promise<Response> {
  return toResponse(request);
}

export async function DELETE(request: Request): Promise<Response> {
  return toResponse(request);
}