import {
  expressCookieReader,
  expressKitHeaders,
  handleSatelliteStaffLogoutRequest,
  satelliteStaffAccessCookieName,
} from "@era/satellite-kit";
import { jsonOk } from "@/lib/api-utils";
import { enterLogisticsStaff, logisticsNestSession, nestHeader, nestQuery, readNestForm, rejectMissingAgency, runWithLogisticsTenant, runWithNestHttp, runWithStaffTenantIfPresent, sendBytes, sendJson, sendRouteError, sendWebResponse } from "../bridge";

export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.post("/api/auth/logout", async (httpReq, httpRes) => {
    try {
      const web = await runWithNestHttp(httpReq, async () => {
        return runWithStaffTenantIfPresent(httpReq, async () => {
          await handleSatelliteStaffLogoutRequest({
            res: httpRes,
            service: "industry_logistics",
            cookies: expressCookieReader(httpReq),
            headers: expressKitHeaders(httpReq),
            cookieName: satelliteStaffAccessCookieName("industry_logistics"),
          });
          const res = jsonOk({ ok: true });
          return sendWebResponse(httpRes, res);
        });
      });
      if (web instanceof Response) await sendWebResponse(httpRes, web);
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}