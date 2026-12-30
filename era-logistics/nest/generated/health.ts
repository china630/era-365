import { sendJson, sendRouteError, withLogisticsPublicHttp } from "../bridge";

export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.get("/api/health", async (httpReq, httpRes) => {
    try {
      await withLogisticsPublicHttp(httpReq, async () => {
        sendJson(httpRes, { ok: true, service: "era-logistics" });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}