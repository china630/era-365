import { sendJson, sendRouteError, withBankPublicHttp } from "../bridge";

export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.get("/api/health", async (httpReq, httpRes) => {
    try {
      await withBankPublicHttp(httpReq, async () => {
        sendJson(httpRes, {
          status: "ok",
          service: "era-bank",
          engineUrl: process.env.ERA_BANK_CORE_URL ?? null,
        });
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}