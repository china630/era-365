import { NextResponse } from "next/server";
import { z } from "zod";
import { ERA_I18N_COOKIE, eraLocaleCookieOptions, isLocale } from "@era/i18n-common";
import { sendJson, sendRouteError, sendWebResponse, withWholesalePublicHttp } from "../bridge";

const schema = z.object({ locale: z.string() });

export function register(http: { get: Function; post: Function; put: Function; patch: Function; delete: Function }) {
  http.post("/api/locale", async (httpReq, httpRes) => {
    try {
      await withWholesalePublicHttp(httpReq, async () => {
        const body = schema.parse(httpReq.body);
        if (!isLocale(body.locale)) {
          sendJson(httpRes, { error: "Unsupported locale" }, 400);
          return;
        }
        const res = NextResponse.json({ ok: true, locale: body.locale });
        const opts = eraLocaleCookieOptions();
        res.cookies.set(ERA_I18N_COOKIE, body.locale, opts);
        res.cookies.set("NEXT_LOCALE", body.locale, opts);
        await sendWebResponse(httpRes, res);
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  });
}