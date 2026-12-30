import { sendJson, sendRouteError, withWholesalePublicHttp } from "../bridge";

export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.get("/api/health", async (httpReq, httpRes) => {
    try {
      await withWholesalePublicHttp(httpReq, async () => {
        sendJson(httpRes, { ok: true, service: "era-wholesale" });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}