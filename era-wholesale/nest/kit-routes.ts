import type { Express, Request as ExpressRequest, Response as ExpressResponse } from "express";
import {
  createOrganizationBindHandlers,
  createRuntimeConfigHandlers,
  platformLinksGet,
} from "@era/satellite-kit";
import { GET as billingStatusGet } from "@era/satellite-kit/billing/status-route";
import "./support-bff-config";
import { registerExpressSupportBff } from "@era/satellite-kit/support/register-express-support-bff";
import { prisma } from "@/lib/prisma";
import {
  runWithNestHttp,
  runWithStaffTenantIfPresent,
  sendRouteError,
  sendWebResponse,
  withWholesalePublicHttp,
} from "./bridge";
import { registerWholesaleStockWriteOffAdmin } from "./stock-write-off-admin";

const runtimeConfig = createRuntimeConfigHandlers({
  getPrisma: () => prisma,
});

const organizationBind = createOrganizationBindHandlers({
  getPrisma: () => prisma,
});

function webRequest(httpReq: ExpressRequest): Request {
  const url = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
  const headers = new Headers();
  for (const [key, value] of Object.entries(httpReq.headers)) {
    if (typeof value === "string") headers.set(key, value);
    else if (Array.isArray(value)) headers.set(key, value.join(", "));
  }
  const method = httpReq.method ?? "GET";
  const init: RequestInit = { method, headers };
  if (method !== "GET" && method !== "HEAD") {
    init.body = JSON.stringify(httpReq.body ?? {});
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
  }
  return new Request(url, init);
}

function mount(
  http: Express,
  method: "get" | "post",
  path: string,
  handler: (request: Request) => Promise<Response>,
) {
  http[method](path, async (httpReq: ExpressRequest, httpRes: ExpressResponse) => {
    try {
      const web = await withWholesalePublicHttp(httpReq, async () =>
        runWithStaffTenantIfPresent(httpReq, async () => handler(webRequest(httpReq))),
      );
      if (web instanceof Response) await sendWebResponse(httpRes, web);
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}

/** Kit re-exports the generator skips. Same handlers as the Next route files. */
export function registerKitRoutes(http: Express) {
  registerWholesaleStockWriteOffAdmin(http);
  registerExpressSupportBff(http, {
    runWithNestHttp,
    runWithStaffTenantIfPresent,
    sendWebResponse,
    sendRouteError,
  });
  mount(http, "get", "/api/public/platform-links", platformLinksGet);
  mount(http, "get", "/api/platform/billing-status", billingStatusGet);
  mount(http, "get", "/api/internal/v1/runtime-config", runtimeConfig.GET);
  mount(http, "post", "/api/internal/v1/runtime-config", runtimeConfig.POST);
  mount(http, "get", "/api/internal/v1/organization/bind", organizationBind.GET);
  mount(http, "post", "/api/internal/v1/organization/bind", organizationBind.POST);
}