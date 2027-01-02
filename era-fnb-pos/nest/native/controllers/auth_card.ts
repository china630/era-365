import { Controller, HttpCode, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { authCookieName, runWithSatelliteTenant } from "@era/satellite-kit";
import { z } from "zod";
import {
  authenticateStaffAccessCard,
  authenticateStaffAccessCardAndPin,
} from "@/lib/access-card/service";
import { getFnbSetting } from "@/lib/fnb-settings";
import { isCardAndPinMode } from "@/lib/staff-auth-mode";
import { ensurePinClockInForStaff } from "@/lib/pin-clock-in";
import { mintStaffPinSession } from "@/lib/staff-pin-session";
import { recordFbAudit } from "@/lib/satellite-audit";
import { assertPinLoginQuota } from "@/lib/fnb-quota";
import { findOutletForPinLogin } from "@/lib/fnb-auth.service";
import { OUTLET_COOKIE } from "@/lib/outlet-session";
import { readTerminalCookie, terminalCookieHeader } from "@/lib/terminal-cookie";
import { cookieSeconds, nestHeader, runWithStaffTenantIfPresent, sendJson, sendRouteError } from "../../bridge";

const schema = z.object({
  card: z.string().min(4).max(256),
  pin: z.string().min(4).max(8).optional(),
});

@Controller()
export class AuthCardController {
  @Post("api/auth/card")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request, @Res({ passthrough: false }) httpRes: Response) {
    try {
      await runWithStaffTenantIfPresent(httpReq, async () => {
        const raw = terminalCookieHeader({ headers: { get: (name: string) => nestHeader(httpReq, name) } });
        const terminal = readTerminalCookie(raw);
        if (!terminal) return sendJson(httpRes, { error: "TERMINAL_REQUIRED" }, 401);

        const body = schema.parse(httpReq.body);
        const ip =
          nestHeader(httpReq, "x-forwarded-for")?.split(",")[0]?.trim() ||
          nestHeader(httpReq, "x-real-ip") ||
          "unknown";
        assertPinLoginQuota(ip);

        return runWithSatelliteTenant(
          { organizationId: terminal.organizationId },
          async () => {
            const outlet = await findOutletForPinLogin(
              terminal.outletId,
              terminal.organizationId,
            );
            if (
              !outlet ||
              (outlet.terminalRevokedAt &&
                outlet.terminalRevokedAt.getTime() >= terminal.boundAt)
            ) {
              return sendJson(httpRes, { error: "TERMINAL_REQUIRED" }, 401);
            }

            const authMode = await getFnbSetting("staff.authMode", {
              org: terminal.organizationId,
              outlet: outlet.id,
            });
            if (isCardAndPinMode(authMode)) {
              const pin = body.pin?.trim() ?? "";
              if (!pin) {
                return sendJson(httpRes, { error: "PIN_REQUIRED" }, 401);
              }
            }

            const auth = isCardAndPinMode(authMode)
              ? await authenticateStaffAccessCardAndPin({
                  organizationId: terminal.organizationId,
                  outletId: outlet.id,
                  payload: body.card,
                  pin: body.pin!.trim(),
                })
              : await authenticateStaffAccessCard({
                  organizationId: terminal.organizationId,
                  outletId: outlet.id,
                  payload: body.card,
                });
            if (!auth.ok) return sendJson(httpRes, { error: auth.error }, auth.status);

            await ensurePinClockInForStaff({
              organizationId: terminal.organizationId,
              staffRosterId: auth.staff.id,
              staffCode: auth.staff.staffCode,
              outletId: outlet.id,
            });
            const minted = await mintStaffPinSession({
              staff: auth.staff,
              organizationId: terminal.organizationId,
              sessionOutletId: outlet.id,
            });
            await recordFbAudit(
              {
                userId: auth.staff.id,
                request: { headers: { get: (name) => nestHeader(httpReq, name) } },
              },
              "StaffRoster",
              auth.staff.id,
              "ACCESS_CARD_LOGIN",
              { last4: auth.staff.accessCardLast4 ?? null },
            );
            const boundOutletId = outlet.id;
            cookieSeconds(httpRes, authCookieName(), minted.token, 60 * 60 * 8);
            cookieSeconds(httpRes, OUTLET_COOKIE, boundOutletId, 60 * 60 * 24 * 30);
            return sendJson(httpRes, { user: minted.user, token: minted.token });
          },
        );
      });
    } catch (err) {
      await sendRouteError(httpRes, err);
    }
  }
}
