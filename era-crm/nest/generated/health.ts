import { NextResponse } from "next/server";
import { sendJson, sendRouteError, withCrmPublicHttp } from "../bridge";



export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.get("/api/health", async (httpReq, httpRes) => {
    try {
      await withCrmPublicHttp(httpReq, async () => {
        sendJson(httpRes, { ok: true, service: "era-crm" });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}
