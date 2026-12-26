import { NextRequest, NextResponse } from "next/server";
import { readOrchBffTokens, orchApiUrl } from "../../../../lib/orch-bff-server";

export const runtime = "nodejs";

async function proxy(req: NextRequest, pathSegments: string[]) {
  const path = `/${pathSegments.join("/")}`;
  const target = new URL(orchApiUrl(path));
  req.nextUrl.searchParams.forEach((value, key) => {
    target.searchParams.set(key, value);
  });

  const { accessToken } = await readOrchBffTokens();
  const headers = new Headers(req.headers);
  headers.delete("host");
  headers.delete("connection");
  if (accessToken && !headers.get("authorization")) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const body =
    req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer();

  const upstream = await fetch(target.toString(), {
    method: req.method,
    headers,
    body,
    redirect: "manual",
  });

  const outHeaders = new Headers(upstream.headers);
  outHeaders.delete("transfer-encoding");

  return new NextResponse(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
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