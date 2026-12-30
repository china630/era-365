import { Controller, HttpCode, HttpException, Post, Req, UnauthorizedException } from "@nestjs/common";
import type { Request } from "express";
import { agencyAuthCookieName, getBearerOrCookieToken, runInSatelliteTenant } from "@era/satellite-kit";
import { requireHotelModule } from "@/lib/hotel-module-gate";
import { serialize } from "@/lib/serialize";
import { agencyReadersFromHeaderMap, requireAgencyPortalSession } from "@/lib/auth/agency-session";
import { findAgencyOwnedReservation } from "@/lib/services/agency-portal.service";
import { uploadReservationAttachmentFile } from "@/lib/services/reservation-attachments.service";
import { nestHeader, readNestForm, withHotelPublicHttp } from "../../bridge";

/**
 * Agency uploads optional passport scan for own reservation.
 * multipart: file + optional kind=PASSPORT_SCAN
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
export class AgencyReservationsIdAttachmentsController {
  @Post("api/agency/reservations/:id/attachments")
  @HttpCode(201)
  post_0(@Req() httpReq: Request) {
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
        const { id } = httpReq.params;
        const reservation = await findAgencyOwnedReservation(session.agencyId, id);
        if (!reservation) {
          throw new HttpException({ error: "Reservation not found" }, 404);
        }

        const form = await readNestForm(httpReq);
        const file = form.get("file");
        if (!(file instanceof File)) {
          throw new HttpException({ error: "file required" }, 400);
        }
        const kindRaw = String(form.get("kind") ?? "PASSPORT_SCAN");
        const kind = kindRaw === "OTHER" ? "OTHER" : "PASSPORT_SCAN";
        const buffer = Buffer.from(await file.arrayBuffer());
        if (buffer.length > 8 * 1024 * 1024) {
          throw new HttpException({ error: "File too large (max 8MB)" }, 400);
        }
        const row = await uploadReservationAttachmentFile({
          reservationId: id,
          fileName: file.name || "passport.bin",
          mimeType: file.type || undefined,
          buffer,
          kind,
        });
        return serialize(row);
      });
    });
  }
}
