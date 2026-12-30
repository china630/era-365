import { sendJson, sendRouteError, withAutoPublicHttp } from "../bridge";



export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.get("/api/health", async (httpReq, httpRes) => {
    try {
      await withAutoPublicHttp(httpReq, async () => {
        sendJson(httpRes, { ok: true, service: "era-auto-service" });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}