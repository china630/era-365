import { NextRequest, NextResponse } from "next/server";
import { readOrchBffTokens } from "../../../../lib/orch-bff-server";
import {
  proxyToOrchApi,
  resolveCpAdminProxyPath,
} from "../../../../lib/orch-cp-proxy";

export const runtime = "nodejs";

async function proxy(req: NextRequest, pathSegments: string[]) {
  const upstreamPath = resolveCpAdminProxyPath(pathSegments);
  if (!upstreamPath) {
    return NextResponse.json({ error: "Forbidden path" }, { status: 403 });
  }
  const { accessToken } = await readOrchBffTokens();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return proxyToOrchApi({ request: req, upstreamPath, accessToken });
}

type RouteCtx = { params: Promise<{ path: string[] }> };

export async function GET(req: NextRequest, ctx: RouteCtx) {
  const { path } = await ctx.params;
  return proxy(req, path);
}

export async function POST(req: NextRequest, ctx: RouteCtx) {
  const { path } = await ctx.params;
  return proxy(req, path);
}

export async function PUT(req: NextRequest, ctx: RouteCtx) {
  const { path } = await ctx.params;
  return proxy(req, path);
}

export async function PATCH(req: NextRequest, ctx: RouteCtx) {
  const { path } = await ctx.params;
  return proxy(req, path);
}

export async function DELETE(req: NextRequest, ctx: RouteCtx) {
  const { path } = await ctx.params;
  return proxy(req, path);
}