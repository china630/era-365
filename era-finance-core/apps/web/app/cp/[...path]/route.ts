import { NextRequest, NextResponse } from "next/server";
import { readFinBffTokens } from "../../../lib/fin-bff-server";
import {
  proxyToControlPlane,
  resolvePublicCpProxyPath,
} from "../../../lib/fin-cp-proxy";

export const runtime = "nodejs";

async function proxy(req: NextRequest, pathSegments: string[]) {
  const upstreamPath = resolvePublicCpProxyPath(pathSegments);
  if (!upstreamPath) {
    return NextResponse.json({ error: "Forbidden path" }, { status: 403 });
  }
  const { cpAccessToken } = await readFinBffTokens();
  return proxyToControlPlane({
    request: req,
    upstreamPath,
    accessToken: cpAccessToken,
  });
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