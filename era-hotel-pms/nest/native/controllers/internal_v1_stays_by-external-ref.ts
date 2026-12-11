import { Controller, HttpException, HttpCode, Get, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { z } from "zod";
import { enterRequestTenant } from "@/lib/request-organization";
import { findStayByExternalRef } from "@/lib/services/reservation.service";
import { pickStayGlobalPersonId } from "@/lib/services/stay-person-lookup.service";
import { assertEnvServiceToken } from "@era/satellite-kit";
const querySchema = z.object({
  externalRef: z.string().min(1),
  organizationId: z.string().min(1),
  folioPerson: z.coerce.number().int().positive().optional(),
});

/**
 * Clinic #21 cutover: resolve hotel stay by Elektraweb RESID / RESNAMEID → MDM person.
 * Bearer SATELLITE_EVENT_SERVICE_TOKEN.
 */

@Controller()
export class InternalV1StaysByExternalRefController {
  @Get("api/internal/v1/stays/by-external-ref")
  @HttpCode(200)
  async get_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {
    const requestUrl = new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1");
    const gate = assertEnvServiceToken({
      expectedEnvKeys: ["SATELLITE_EVENT_SERVICE_TOKEN"],
      authorization: nestHeader(httpReq, "authorization"),
      xServiceToken: nestHeader(httpReq, "x-service-token"),
    });
    if (!gate.ok) throw new HttpException({ error: gate.error }, 401);

    const url = requestUrl;
    const parsed = querySchema.safeParse({
      externalRef: url.searchParams.get("externalRef") ?? "",
      organizationId: url.searchParams.get("organizationId") ?? "",
      folioPerson: url.searchParams.get("folioPerson") || undefined,
    });
    if (!parsed.success) {
      throw new HttpException({ error: "externalRef and organizationId required" }, 400);
    }

    const { externalRef, organizationId, folioPerson } = parsed.data;
    enterRequestTenant(organizationId);

    const stay = await findStayByExternalRef(organizationId, externalRef);
    if (!stay) {
      return { found: false, globalPersonId: null };
    }

    const globalPersonId = pickStayGlobalPersonId(
      {
        guest: stay.guest,
        reservationGuests: stay.paxGuests,
      },
      folioPerson ?? null,
    );
    return {
      found: true,
      reservationId: stay.id,
      globalPersonId,
      checkInDate: stay.checkInDate.toISOString(),
      checkOutDate: stay.checkOutDate.toISOString(),
    };
    });
  }
}
