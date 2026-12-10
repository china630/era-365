import { Controller, HttpException, HttpCode, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { runWithStaffTenantIfPresent, nestHeader } from "../../bridge";
import { z } from "zod";
import { enterRequestTenant } from "@/lib/request-organization";
import { listClinicSyncSnapshot } from "@/lib/services/clinic-sync-snapshot.service";
import { getSecret } from "@era/satellite-kit/secrets";
const bodySchema = z.object({
  organizationId: z.string().min(1),
  openReservationIds: z.array(z.string().min(1)).max(200).default([]),
});

function assertServiceToken(request: Request): boolean {
  const expected = getSecret("SATELLITE_EVENT_SERVICE_TOKEN").trim();
  if (!expected) return false;
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  return token === expected;
}

/** In-house medical guests plus which of the clinic's open stays are already checked out. */

@Controller()
export class InternalV1ReservationsClinicSyncController {
  @Post("api/internal/v1/reservations/clinic-sync")
  @HttpCode(200)
  async post_0(@Req() httpReq: Request) {
    return runWithStaffTenantIfPresent(httpReq, async () => {


  if (!assertServiceToken({ headers: { get: (name: string) => nestHeader(httpReq, name) }, url: new URL(httpReq.originalUrl ?? httpReq.url ?? "/", "http://127.0.0.1").toString() })) {
    throw new HttpException({ error: "Unauthorized" }, 401);
  }
  const body = bodySchema.parse((httpReq.body == null || httpReq.body === "" ? {} : httpReq.body));
  enterRequestTenant(body.organizationId);
  const snapshot = await listClinicSyncSnapshot(body);
  return snapshot;
    });
  }
}
