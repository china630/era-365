import { kitResultToNext } from "../tenancy/organization-bind";
import { handleSupportBffRequest } from "./support-bff-route";
import {
  SUPPORT_BFF_EXPRESS_MOUNT_PATH,
  configureSupportBff,
  getSupportBffBindings,
  type SupportBffBindings,
} from "./support-bff-bindings";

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

export type RegisterExpressSupportBffOptions = SupportBffBindings;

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

/** Mount `GET`+`POST` support BFF on an Express app (industry satellite kit routes). */
export function registerExpressSupportBff(
  http: ExpressApp,
  bridge: Bridge,
  options?: RegisterExpressSupportBffOptions,
): void {
  if (options) configureSupportBff(options);
  else getSupportBffBindings();
  const handler = async (httpReq: ExpressRequest, httpRes: ExpressResponse) => {
    try {
      const kitResult = await bridge.runWithNestHttp(httpReq, async () =>
        bridge.runWithStaffTenantIfPresent(httpReq, async () =>
          handleSupportBffRequest(webRequest(httpReq)),
        ),
      );
      const web = await kitResultToNext(kitResult);
      await bridge.sendWebResponse(httpRes, web);
    } catch (err) {
      await bridge.sendRouteError(httpRes, err);
    }
  };
  http.get(SUPPORT_BFF_EXPRESS_MOUNT_PATH, handler);
  http.post(SUPPORT_BFF_EXPRESS_MOUNT_PATH, handler);
}