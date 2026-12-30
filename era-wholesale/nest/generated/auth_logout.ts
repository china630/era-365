import {
  expressCookieReader,
  expressKitHeaders,
  handleSatelliteStaffLogoutRequest,
  satelliteStaffAccessCookieName,
} from "@era/satellite-kit";
import { jsonOk } from "@/lib/api-utils";
import { sendWebResponse, sendRouteError, withWholesaleOptionalStaffHttp } from "../bridge";

export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.post("/api/auth/logout", async (httpReq, httpRes) => {
    try {
      await withWholesaleOptionalStaffHttp(httpReq, async () => {
        await handleSatelliteStaffLogoutRequest({
          res: httpRes,
          service: "industry_wholesale",
          cookies: expressCookieReader(httpReq),
          headers: expressKitHeaders(httpReq),
          cookieName: satelliteStaffAccessCookieName("industry_wholesale"),
        });
        const res = jsonOk({ ok: true });
        await sendWebResponse(httpRes, res);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}