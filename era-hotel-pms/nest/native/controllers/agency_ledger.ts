import { Controller, Get, HttpCode, Req, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { agencyAuthCookieName, getBearerOrCookieToken, runInSatelliteTenant } from "@era/satellite-kit";
import { requireHotelModule } from "@/lib/hotel-module-gate";
import { todayBakuYmd } from "@era/satellite-kit/time";
import { serialize } from "@/lib/serialize";
import { agencyReadersFromHeaderMap, requireAgencyPortalSession } from "@/lib/auth/agency-session";
import { getAgencyLedger } from "@/lib/services/agency-ledger.service";
import { nestHeader, withHotelPublicHttp } from "../../bridge";

/**
 * Agency portal City Ledger statement (read-only).
 * Scoped to session.agencyId — never accepts party id from query.
 */

function agencyCredentialMissing(httpReq: Request): boolean {
  const token = getBearerOrCookieToken(
    {
      get(name: string) {
        const raw = String(httpReq.headers?.cookie ?? "");
        for (const part of raw.split(";")) {
          const eq = part.indexOf("=");
          if (eq <= 0) continue;
          if (part.slice(0, eq).trim() === name) {
            return { value: decodeURIComponent(part.slice(eq + 1).trim()) };
          }
        }
        return undefined;
      },
    },
    { get: (name: string) => httpReq.get?.(name) ?? null },
    agencyAuthCookieName(),
  );
  return !token;
}

@Controller()
export class AgencyLedgerController {
  @Get("api/agency/ledger")
  @HttpCode(200)
  get_0(@Req() httpReq: Request) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    if (agencyCredentialMissing(httpReq)) {
      throw new UnauthorizedException({ error: "Unauthorized" });
    }
    return withHotelPublicHttp(httpReq, async () => {
      const session = await requireAgencyPortalSession(
        agencyReadersFromHeaderMap({
          cookieHeader: typeof httpReq.headers.cookie === "string" ? httpReq.headers.cookie : null,
          getHeader: (name) => nestHeader(httpReq, name),
        }),
      );
      return runInSatelliteTenant(session.organizationId, async () => {
        await requireHotelModule("hotel_agency_portal", session.organizationId);
        const fromStr = requestUrl.searchParams.get("from") ?? todayBakuYmd();
        const toStr = requestUrl.searchParams.get("to") ?? fromStr;
        const from = new Date(fromStr);
        const to = new Date(toStr);
        to.setHours(23, 59, 59, 999);
        const ledger = await getAgencyLedger(session.agencyId, from, to);
        return serialize({
          agencyId: session.agencyId,
          agencyCode: session.agencyCode,
          from: fromStr,
          to: toStr,
          opening: ledger.opening,
          newCharges: ledger.newCharges,
          payments: ledger.payments,
          cashPaid: ledger.cashPaid,
          netAmount: ledger.netAmount,
          cityLedger: ledger.cityLedger,
          closing: ledger.closing,
          statementBalance: ledger.statementBalance,
          reservationCount: ledger.reservationCount,
          folioCount: ledger.folioCount,
          lines: ledger.lines,
        });
      });
    });
  }
}
