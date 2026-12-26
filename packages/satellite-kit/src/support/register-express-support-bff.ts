import { handleSupportBffRequest } from "./support-bff-route";

type ExpressRequest = {
  method?: string;
  url?: string;
  originalUrl?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
};

type ExpressResponse = unknown;

type ExpressMount = (
  path: string,
  handler: (req: ExpressRequest, res: ExpressResponse) => void | Promise<void>,
) => void;

type ExpressApp = {
  get: ExpressMount;
  post: ExpressMount;
};

type Bridge = {
  runWithNestHttp: <T>(req: ExpressRequest, fn: () => Promise<T>) => Promise<T>;
  runWithStaffTenantIfPresent: <T>(req: ExpressRequest, fn: () => Promise<T>) => Promise<T>;
  sendWebResponse: (res: ExpressResponse, web: Response) => Promise<void>;
  sendRouteError: (res: ExpressResponse, err: unknown) => Promise<void>;
};

export function supportBffKitResultFromExpress(
  httpReq: ExpressRequest,
): Promise<import("../tenancy/organization-bind").KitHttpResult> {
  return handleSupportBffRequest(webRequest(httpReq));
}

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

/** Mount `GET`+`POST /api/support/*` on an Express app (industry satellite kit routes). */
export function registerExpressSupportBff(http: ExpressApp, bridge: Bridge): void {
  const handler = async (httpReq: ExpressRequest, httpRes: ExpressResponse) => {
    try {
      const web = await bridge.runWithNestHttp(httpReq, async () =>
        bridge.runWithStaffTenantIfPresent(httpReq, async () =>
          handleSupportBffRequest(webRequest(httpReq)),
        ),
      );
      if (web instanceof Response) await bridge.sendWebResponse(httpRes, web);
    } catch (err) {
      await bridge.sendRouteError(httpRes, err);
    }
  };
  http.get("/api/support/*", handler);
  http.post("/api/support/*", handler);
}