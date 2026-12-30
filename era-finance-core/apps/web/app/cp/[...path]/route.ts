import { NextRequest, NextResponse } from "next/server";
import {
  applyCpRefreshedTokensToResponse,
  refreshFinanceCpTokensFromCookies,
} from "../../../lib/fin-bff-refresh-upstream";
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
  let { cpAccessToken } = await readFinBffTokens();
  let response = await proxyToControlPlane({
    request: req,
    upstreamPath,
    accessToken: cpAccessToken,
  });
  if (response.status === 401) {
    const rotated = await refreshFinanceCpTokensFromCookies();
    if (rotated.ok) {
      cpAccessToken = rotated.accessToken;
      response = await proxyToControlPlane({
        request: req,
        upstreamPath,
        accessToken: cpAccessToken,
      });
      const wrapped = new NextResponse(response.body, {
        status: response.status,
        headers: response.headers,
      });
      applyCpRefreshedTokensToResponse(wrapped, rotated);
      return wrapped;
    }
    if (rotated.status === 503) {
      return NextResponse.json(
        { error: "Session revocation store unavailable" },
        { status: 503 },
      );
    }
  }
  return response;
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