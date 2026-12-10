import type { NextRequest } from "next/server";
import { proxyMdmService } from "../../../../../../lib/site/mdm-service-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(
  request: NextRequest,
  context: { params: Promise<{ path?: string[] }> },
) {
  const { path } = await context.params;
  const suffix = path?.length ? `/${path.join("/")}` : "";
  return proxyMdmService(request, `/internal/v1/mdm/persons${suffix}`);
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
