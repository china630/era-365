import { Controller, Get, HttpCode, HttpException, Post, Req, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { agencyAuthCookieName, getBearerOrCookieToken, runInSatelliteTenant } from "@era/satellite-kit";
import { requireHotelModule } from "@/lib/hotel-module-gate";
import { serialize } from "@/lib/serialize";
import { agencyReadersFromHeaderMap, requireAgencyPortalSession } from "@/lib/auth/agency-session";
import {
  agencyQuoteAvailability,
  createAgencyPortalReservation,
  listAgencyContracts,
  listAgencyOwnReservations,
} from "@/lib/services/agency-portal.service";
import { nestHeader, withHotelPublicHttp } from "../../bridge";

const quoteSchema = z.object({
  salesContractId: z.string().uuid(),
  roomTypeId: z.string().uuid(),
  checkInDate: z.string().min(8),
  checkOutDate: z.string().min(8),
});

const createSchema = quoteSchema.extend({
  guestFullName: z.string().min(2),
  guestPhone: z.string().optional(),
  guestEmail: z.string().email().optional(),
  guestNationality: z.string().optional(),
  adults: z.number().int().min(1).optional(),
  externalRef: z.string().min(1).max(64).optional(),
});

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

function agencyReaders(httpReq: Request) {
  return agencyReadersFromHeaderMap({
    cookieHeader: typeof httpReq.headers.cookie === "string" ? httpReq.headers.cookie : null,
    getHeader: (name) => nestHeader(httpReq, name),
  });
}

@Controller()
export class AgencyReservationsController {
  @Get("api/agency/reservations")
  @HttpCode(200)
  get_0(@Req() httpReq: Request) {
    if (agencyCredentialMissing(httpReq)) {
      throw new UnauthorizedException({ error: "Unauthorized" });
    }
    return withHotelPublicHttp(httpReq, async () => {
      const session = await requireAgencyPortalSession(agencyReaders(httpReq));
      return runInSatelliteTenant(session.organizationId, async () => {
        await requireHotelModule("hotel_agency_portal", session.organizationId);
        const [contracts, reservations] = await Promise.all([
          listAgencyContracts(session.agencyId),
          listAgencyOwnReservations(session.agencyId),
        ]);
        return serialize({
          agencyId: session.agencyId,
          agencyCode: session.agencyCode,
          email: session.email,
          contracts,
          reservations,
        });
      });
    });
  }

  @Post("api/agency/reservations")
  @HttpCode(200)
  post_1(@Req() httpReq: Request) {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    if (agencyCredentialMissing(httpReq)) {
      throw new UnauthorizedException({ error: "Unauthorized" });
    }
    return withHotelPublicHttp(httpReq, async () => {
      const session = await requireAgencyPortalSession(agencyReaders(httpReq));
      return runInSatelliteTenant(session.organizationId, async () => {
        await requireHotelModule("hotel_agency_portal", session.organizationId);
        const action = requestUrl.searchParams.get("action") ?? "create";
        const body = httpReq.body == null || httpReq.body === "" ? {} : httpReq.body;

        if (action === "quote") {
          const input = quoteSchema.parse(body);
          const result = await agencyQuoteAvailability({
            agencyId: session.agencyId,
            salesContractId: input.salesContractId,
            roomTypeId: input.roomTypeId,
            checkInDate: new Date(input.checkInDate),
            checkOutDate: new Date(input.checkOutDate),
          });
          return serialize(result);
        }

        const input = createSchema.parse(body);
        const reservation = await createAgencyPortalReservation({
          agencyId: session.agencyId,
          salesContractId: input.salesContractId,
          roomTypeId: input.roomTypeId,
          checkInDate: new Date(input.checkInDate),
          checkOutDate: new Date(input.checkOutDate),
          guest: {
            fullName: input.guestFullName,
            phone: input.guestPhone,
            email: input.guestEmail,
            nationality: input.guestNationality,
          },
          adults: input.adults,
          bookerEmail: session.email,
          externalRef: input.externalRef,
          audit: { userId: session.sub, request: { headers: { get: (name: string) => nestHeader(httpReq, name) } } },
        });
        throw new HttpException(serialize(reservation), 201);
      });
    });
  }
}
